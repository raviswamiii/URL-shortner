"""Admin two-factor authentication (ADR-023): TOTP codes, secrets, setup and recovery codes.

TOTP follows RFC 6238 with the settings every authenticator app uses: HMAC-SHA1, 6 digits and
30-second steps. One step either side is accepted for clock drift, and a step is never accepted
twice (`User.totp_last_step`), so a code seen over someone's shoulder can't be replayed.

Secrets are Fernet-encrypted with TOTP_ENCRYPTION_KEY. If they can't be decrypted (key missing
or wrong) every check fails closed with `TwoFactorUnavailable`: there is no way around 2FA.
Setup codes and recovery codes are random and stored only as SHA-256 hashes.
"""

import base64
import hashlib
import hmac
import re
import secrets
import struct
from datetime import UTC, datetime, timedelta
from typing import Literal, NamedTuple
from urllib.parse import quote, urlencode

from cryptography.fernet import InvalidToken, MultiFernet
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import TotpRecoveryCode, User

TOTP_DIGITS = 6
TOTP_STEP_SECONDS = 30
TOTP_DRIFT_STEPS = 1
# 160 bits, the secret length RFC 4226 recommends.
SECRET_BYTES = 20
# 128 bits: a setup code is the one thing a password alone can't give an attacker.
SETUP_CODE_BYTES = 16
SETUP_CODE_LIFETIME = timedelta(hours=72)
RECOVERY_CODE_COUNT = 10
# 80 bits each, shown as `xxxxx-xxxxx-xxxxx-xxxxx`. Online guessing is held back by the 2FA
# rate limits; the length keeps the stored SHA-256 hashes from being reversed offline too, should
# a copy of the database leak.
RECOVERY_CODE_BYTES = 10
RECOVERY_CODE_GROUP = 5
ISSUER = "SHRTO9 Admin"
UNREADABLE_SECRET_MESSAGE = "A 2FA secret can't be decrypted with the configured keys."

# Which step of admin 2FA a session is at; `verified` gives admin access.
TwoFactorState = Literal["setup_required", "code_required", "verified"]

_TOTP_CODE = re.compile(r"[0-9]{6}")
_RECOVERY_CODE = re.compile(rf"[0-9a-f]{{{RECOVERY_CODE_BYTES * 2}}}")


class TwoFactorUnavailable(Exception):
    """The authenticator secrets can't be read: TOTP_ENCRYPTION_KEY is missing or wrong."""


# TOTP --------------------------------------------------------------------------------------------


def hotp(key: bytes, counter: int, digits: int = TOTP_DIGITS) -> str:
    """RFC 4226 HOTP value of `counter` (the dynamic truncation of HMAC-SHA1)."""
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    value = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(value % 10**digits).zfill(digits)


def time_step(now: datetime) -> int:
    return int(now.timestamp()) // TOTP_STEP_SECONDS


def new_secret() -> str:
    """A new authenticator secret in base32, the form apps and QR codes use (no padding)."""
    return base64.b32encode(secrets.token_bytes(SECRET_BYTES)).decode().rstrip("=")


def _secret_key(secret: str) -> bytes:
    return base64.b32decode(secret + "=" * (-len(secret) % 8))


def matching_step(secret: str, code: str, now: datetime, last_step: int | None) -> int | None:
    """The time step `code` belongs to, if it is valid now and newer than `last_step`."""
    code = re.sub(r"\s", "", code)
    if not _TOTP_CODE.fullmatch(code):
        return None
    key = _secret_key(secret)
    current = time_step(now)
    for step in range(current - TOTP_DRIFT_STEPS, current + TOTP_DRIFT_STEPS + 1):
        if last_step is not None and step <= last_step:
            continue
        if hmac.compare_digest(hotp(key, step), code):
            return step
    return None


def otpauth_uri(email: str, secret: str) -> str:
    """The `otpauth://` address authenticator apps read from the setup QR code."""
    label = quote(f"{ISSUER}:{email}")
    query = urlencode(
        {
            "secret": secret,
            "issuer": ISSUER,
            "algorithm": "SHA1",
            "digits": TOTP_DIGITS,
            "period": TOTP_STEP_SECONDS,
        },
        quote_via=quote,
    )
    return f"otpauth://totp/{label}?{query}"


# Encryption of the secrets -----------------------------------------------------------------------


def _fernet() -> MultiFernet:
    try:
        keys = settings.totp_keys
    except ValueError as exc:
        raise TwoFactorUnavailable(str(exc)) from None
    return MultiFernet(list(keys))


def encrypt_secret(secret: str) -> str:
    return _fernet().encrypt(secret.encode()).decode()


def decrypt_secret(token: str) -> str:
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        raise TwoFactorUnavailable(UNREADABLE_SECRET_MESSAGE) from None


def reencrypt_secret(token: str) -> str:
    """The same secret encrypted with the current key (for key rotation)."""
    try:
        return _fernet().rotate(token.encode()).decode()
    except InvalidToken:
        raise TwoFactorUnavailable(UNREADABLE_SECRET_MESSAGE) from None


# Setup and recovery codes ------------------------------------------------------------------------


def hash_code(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def setup_code_matches(user: User, code: str, now: datetime) -> bool:
    expires_at = user.totp_setup_code_expires_at
    if user.totp_setup_code_hash is None or expires_at is None or expires_at <= now:
        return False
    return hmac.compare_digest(hash_code(code.strip()), user.totp_setup_code_hash)


class SetupCode(NamedTuple):
    code: str
    expires_at: datetime


def issue_setup_code(user: User, now: datetime) -> SetupCode:
    """A new one-time setup code for `user`, replacing any earlier one. The caller commits."""
    issued = SetupCode(secrets.token_urlsafe(SETUP_CODE_BYTES), now + SETUP_CODE_LIFETIME)
    user.totp_setup_code_hash = hash_code(issued.code)
    user.totp_setup_code_expires_at = issued.expires_at
    return issued


def new_recovery_codes() -> list[str]:
    codes = (secrets.token_hex(RECOVERY_CODE_BYTES) for _ in range(RECOVERY_CODE_COUNT))
    return [
        "-".join(
            code[i : i + RECOVERY_CODE_GROUP] for i in range(0, len(code), RECOVERY_CODE_GROUP)
        )
        for code in codes
    ]


def normalize_recovery_code(code: str) -> str | None:
    """The stored form of a typed recovery code (lowercase, no dash), or None if it isn't one."""
    normalized = re.sub(r"[\s-]", "", code).lower()
    return normalized if _RECOVERY_CODE.fullmatch(normalized) else None


async def replace_recovery_codes(db: AsyncSession, user: User) -> list[str]:
    """Delete the account's recovery codes and add new ones; returns them for showing once."""
    await db.execute(delete(TotpRecoveryCode).where(TotpRecoveryCode.user_id == user.id))
    codes = new_recovery_codes()
    db.add_all(
        TotpRecoveryCode(user_id=user.id, code_hash=hash_code(code.replace("-", "")))
        for code in codes
    )
    return codes


async def reset_two_factor(db: AsyncSession, user: User, now: datetime) -> SetupCode:
    """Turn 2FA off for `user` and issue a new setup code (returned once; only its hash is kept).

    Sessions raised to 2FA stop working at once (see `mfa_stamp`). The caller logs and commits.
    """
    user.totp_secret = None
    user.totp_enabled_at = None
    user.totp_last_step = None
    await db.execute(delete(TotpRecoveryCode).where(TotpRecoveryCode.user_id == user.id))
    return issue_setup_code(user, now)


def mfa_stamp(enabled_at: datetime) -> str:
    """The `mfa` claim of a session raised to 2FA: when 2FA was set up.

    A reset clears `totp_enabled_at` (and a new setup sets a new time), so sessions raised
    before it no longer match and lose admin access at once.
    """
    return enabled_at.astimezone(UTC).isoformat()


def session_has_two_factor(user: User, mfa: str | None) -> bool:
    """Whether a session's `mfa` claim matches the account's current 2FA setup."""
    if user.totp_enabled_at is None or mfa is None:
        return False
    return hmac.compare_digest(mfa, mfa_stamp(user.totp_enabled_at))


def two_factor_state(user: User, mfa: str | None) -> TwoFactorState:
    """Which 2FA step an admin session is at (`verified` gives admin access).

    With `ADMIN_TWO_FACTOR_ENABLED` off every admin session counts as `verified`.
    """
    if not settings.admin_two_factor_enabled:
        return "verified"
    if user.totp_enabled_at is None:
        return "setup_required"
    return "verified" if session_has_two_factor(user, mfa) else "code_required"

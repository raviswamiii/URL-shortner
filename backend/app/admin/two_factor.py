"""Admin two-factor authentication endpoints (ADR-023).

They exist only while `ADMIN_TWO_FACTOR_ENABLED` is on (it is off by default); otherwise every
one answers 404.

Setup is a two-step exchange that needs three things: the account password, a one-time setup code
issued by a super admin (or the owner's server command), and a code from the new authenticator.
Someone who only knows an admin's password can't enroll their own authenticator: the setup code
reaches the admin by another channel and only its hash is stored.

1. `POST /setup` checks the password and setup code, stores a new encrypted secret (still
   pending) and returns it once, as text and as an `otpauth://` address for the QR code.
2. `POST /setup/confirm` checks the setup code again and a code from the app, turns 2FA on,
   uses up the setup code and returns ten recovery codes, shown once.

After that, `POST /verify` takes a code from the app, or a recovery code (each works once), and
raises the session to admin access. Each successful check replaces the session cookie with one
carrying the 2FA stamp and revokes the old session.

Wrong codes count toward two limits (5 per session, 20 per account, per 15 minutes; see
`app.rate_limit`). Both end with their window, so neither can lock an account indefinitely.
"""

import logging
from datetime import UTC, datetime
from typing import NoReturn

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app import two_factor
from app.admin.audit import record_action
from app.admin.routes import admin_me_response
from app.admin.schemas import (
    AdminMeResponse,
    RecoveryCodesRequest,
    RecoveryCodesResponse,
    TwoFactorConfirmRequest,
    TwoFactorSetupRequest,
    TwoFactorSetupResponse,
    TwoFactorVerifyRequest,
)
from app.authorization import (
    AdminWriter,
    TwoFactorPendingAdminWriter,
    require_two_factor_enabled,
)
from app.config import settings
from app.models import TotpRecoveryCode, User
from app.rate_limit import RateLimit, RateLimits, too_many_requests
from app.routes import DbSession, database_unavailable, password_change_rate_limiter
from app.security import (
    CurrentSession,
    create_access_token,
    revoke_session,
    set_access_cookie,
    verify_password,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/admin/two-factor",
    tags=["admin"],
    dependencies=[Depends(require_two_factor_enabled)],
)

FIFTEEN_MINUTES = 15 * 60
session_failure_limiter = RateLimit(
    "2fa-session", settings.two_factor_failures_per_session_per_15_min, FIFTEEN_MINUTES
)
account_failure_limiter = RateLimit(
    "2fa-account", settings.two_factor_failures_per_account_per_15_min, FIFTEEN_MINUTES
)
LIMIT_MESSAGE = "Too many wrong codes. Try again in {retry_after}s."
WRONG_SETUP_MESSAGE = (
    "The password or setup code is wrong, or the setup code has expired. "
    "Ask a super admin for a new setup code if you need one."
)
WRONG_CODE_MESSAGE = "That code isn't right. Check that your device's clock is correct."
ALREADY_ENABLED_MESSAGE = "Two-factor authentication is already set up for this account."
NOT_ENABLED_MESSAGE = "Set up two-factor authentication first."
SETUP_NOT_STARTED_MESSAGE = "Start the setup again."
UNAVAILABLE_MESSAGE = "Two-factor authentication is unavailable right now. Try again later."


def _bad_request(detail: str) -> NoReturn:
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)


def _conflict(detail: str) -> NoReturn:
    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def _unavailable() -> HTTPException:
    """503 when the secrets can't be read (key missing or wrong): 2FA fails closed."""
    # The exception's message names the setting, never a key; it is still not logged.
    logger.error("Admin 2FA secrets can't be read: check TOTP_ENCRYPTION_KEY.")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=UNAVAILABLE_MESSAGE
    )


async def _check_failure_limits(limits: RateLimits, session: CurrentSession) -> None:
    """429 when either failure window is already full (nothing is counted here)."""
    for limiter, key in (
        (session_failure_limiter, session.claims.session_id),
        (account_failure_limiter, str(session.user.id)),
    ):
        retry_after = await limiter.retry_after_if_full(limits, key)
        if retry_after is not None:
            raise too_many_requests(LIMIT_MESSAGE, retry_after)


async def _failed(limits: RateLimits, session: CurrentSession, detail: str) -> NoReturn:
    """Count one wrong code or password, then answer 400.

    Counting commits the database session, so it must come before anything is changed.
    """
    await session_failure_limiter.record(limits, session.claims.session_id)
    await account_failure_limiter.record(limits, str(session.user.id))
    _bad_request(detail)


async def _lock(db: AsyncSession, user: User) -> None:
    """Re-read the account under a row lock, so two requests can't use one code twice."""
    try:
        await db.refresh(user, with_for_update=True)
    except (SQLAlchemyError, OSError) as exc:
        raise database_unavailable(exc, "locking account", UNAVAILABLE_MESSAGE) from exc


async def _commit(db: AsyncSession, action: str) -> None:
    try:
        await db.commit()
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(exc, action, UNAVAILABLE_MESSAGE) from exc


async def _raise_session(
    db: AsyncSession, session: CurrentSession, enabled_at: datetime, response: Response, action: str
) -> str:
    """Revoke the password-only session and set a cookie carrying the 2FA stamp. Commits."""
    mfa = two_factor.mfa_stamp(enabled_at)
    await revoke_session(db, session.claims)
    await _commit(db, action)
    set_access_cookie(response, create_access_token(session.user, mfa=mfa))
    return mfa


@router.post("/setup", response_model=TwoFactorSetupResponse)
async def start_setup(
    payload: TwoFactorSetupRequest,
    session: TwoFactorPendingAdminWriter,
    db: DbSession,
    limits: RateLimits,
) -> TwoFactorSetupResponse:
    """Check the password and setup code, then return a new authenticator key (step 1).

    Starting again replaces a pending key; the setup code stays valid until setup is confirmed.
    """
    await _check_failure_limits(limits, session)
    user = session.user
    await _lock(db, user)
    if user.totp_enabled_at is not None:
        _conflict(ALREADY_ENABLED_MESSAGE)
    # Both are always checked, so the answer takes as long whichever one is wrong.
    password_ok = verify_password(payload.password, user.password_hash)
    code_ok = two_factor.setup_code_matches(user, payload.setup_code, datetime.now(UTC))
    if not (password_ok and code_ok):
        await _failed(limits, session, WRONG_SETUP_MESSAGE)
    secret = two_factor.new_secret()
    try:
        user.totp_secret = two_factor.encrypt_secret(secret)
    except two_factor.TwoFactorUnavailable:
        raise _unavailable() from None
    await _commit(db, "starting 2FA setup")
    return TwoFactorSetupResponse(
        secret=secret, otpauth_uri=two_factor.otpauth_uri(user.email, secret)
    )


@router.post("/setup/confirm", response_model=RecoveryCodesResponse)
async def confirm_setup(
    payload: TwoFactorConfirmRequest,
    session: TwoFactorPendingAdminWriter,
    db: DbSession,
    limits: RateLimits,
    response: Response,
) -> RecoveryCodesResponse:
    """Turn 2FA on with a code from the new authenticator; returns the recovery codes once."""
    await _check_failure_limits(limits, session)
    user = session.user
    await _lock(db, user)
    if user.totp_enabled_at is not None:
        _conflict(ALREADY_ENABLED_MESSAGE)
    now = datetime.now(UTC)
    if not two_factor.setup_code_matches(user, payload.setup_code, now):
        await _failed(limits, session, WRONG_SETUP_MESSAGE)
    if user.totp_secret is None:
        _conflict(SETUP_NOT_STARTED_MESSAGE)
    try:
        secret = two_factor.decrypt_secret(user.totp_secret)
    except two_factor.TwoFactorUnavailable:
        raise _unavailable() from None
    step = two_factor.matching_step(secret, payload.code, now, None)
    if step is None:
        await _failed(limits, session, WRONG_CODE_MESSAGE)

    user.totp_enabled_at = now
    user.totp_last_step = step
    user.totp_setup_code_hash = None
    user.totp_setup_code_expires_at = None
    try:
        codes = await two_factor.replace_recovery_codes(db, user)
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(exc, "enabling 2FA", UNAVAILABLE_MESSAGE) from exc
    record_action(
        db,
        user,
        "admin.2fa_enabled",
        target_type="user",
        target_id=user.id,
        target_label=user.email,
    )
    await _raise_session(db, session, now, response, "enabling 2FA")
    return RecoveryCodesResponse(recovery_codes=codes)


async def _use_recovery_code(db: AsyncSession, user: User, code: str) -> int | None:
    """Delete the matching recovery code; returns how many are left, or None if none matched."""
    normalized = two_factor.normalize_recovery_code(code)
    if normalized is None:
        return None
    used = await db.scalar(
        delete(TotpRecoveryCode)
        .where(
            TotpRecoveryCode.user_id == user.id,
            TotpRecoveryCode.code_hash == two_factor.hash_code(normalized),
        )
        .returning(TotpRecoveryCode.id)
    )
    if used is None:
        return None
    remaining = await db.scalar(
        select(func.count())
        .select_from(TotpRecoveryCode)
        .where(TotpRecoveryCode.user_id == user.id)
    )
    return remaining or 0


@router.post("/verify", response_model=AdminMeResponse)
async def verify(
    payload: TwoFactorVerifyRequest,
    session: TwoFactorPendingAdminWriter,
    db: DbSession,
    limits: RateLimits,
    response: Response,
) -> AdminMeResponse:
    """Raise this session to admin access with an authenticator code or a recovery code."""
    user = session.user
    if user.totp_enabled_at is None:
        _conflict(NOT_ENABLED_MESSAGE)
    await _check_failure_limits(limits, session)
    await _lock(db, user)
    # Read again under the lock: a super admin may have reset 2FA in the meantime.
    enabled_at, encrypted = user.totp_enabled_at, user.totp_secret
    if enabled_at is None or encrypted is None:
        _conflict(NOT_ENABLED_MESSAGE)
    try:
        secret = two_factor.decrypt_secret(encrypted)
    except two_factor.TwoFactorUnavailable:
        raise _unavailable() from None

    step = two_factor.matching_step(secret, payload.code, datetime.now(UTC), user.totp_last_step)
    if step is not None:
        user.totp_last_step = step
    else:
        try:
            remaining = await _use_recovery_code(db, user, payload.code)
        except (SQLAlchemyError, OSError) as exc:
            await db.rollback()
            raise database_unavailable(exc, "checking recovery code", UNAVAILABLE_MESSAGE) from exc
        if remaining is None:
            await _failed(limits, session, WRONG_CODE_MESSAGE)
        record_action(
            db,
            user,
            "admin.2fa_recovery_code_used",
            target_type="user",
            target_id=user.id,
            target_label=user.email,
            details={"remaining": remaining},
        )
    mfa = await _raise_session(db, session, enabled_at, response, "verifying 2FA")
    return admin_me_response(user, mfa)


@router.post("/recovery-codes", response_model=RecoveryCodesResponse)
async def regenerate_recovery_codes(
    payload: RecoveryCodesRequest, admin: AdminWriter, db: DbSession, limits: RateLimits
) -> RecoveryCodesResponse:
    """Replace every recovery code with ten new ones, shown once (needs a 2FA session)."""
    await password_change_rate_limiter.enforce(
        limits, str(admin.id), message="Too many attempts. Try again in {retry_after}s."
    )
    if not verify_password(payload.password, admin.password_hash):
        _bad_request("Password is incorrect.")
    await _lock(db, admin)
    try:
        codes = await two_factor.replace_recovery_codes(db, admin)
    except (SQLAlchemyError, OSError) as exc:
        await db.rollback()
        raise database_unavailable(exc, "replacing recovery codes", UNAVAILABLE_MESSAGE) from exc
    record_action(
        db,
        admin,
        "admin.2fa_recovery_codes_regenerated",
        target_type="user",
        target_id=admin.id,
        target_label=admin.email,
    )
    await _commit(db, "replacing recovery codes")
    return RecoveryCodesResponse(recovery_codes=codes)

"""Administrative activity log (ADR-014).

Entries are added to the same session as the change they describe, so both are committed, or
rolled back, together. The table is append-only: database triggers reject UPDATE, DELETE and
TRUNCATE.
"""

from typing import Any, Literal

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import CLI_ACTOR_ROLE, AdminActivityLog, User

AuditAction = Literal[
    "user.block",
    "user.unblock",
    "user.delete",
    "user.role",
    "admin.create",
    "admin.password_change",
    "link.disable",
    "link.enable",
    "link.delete",
    "message.handle",
    "message.reopen",
    "message.delete",
    "super_admin.grant",
    "super_admin.revoke",
    "domain.remove",
    "api_key.revoke",
    "clicks.purge",
    "login_limits.clear",
    "blocked_domain.add",
    "blocked_domain.remove",
    # Admin 2FA (ADR-023). Setup codes and recovery codes themselves are never logged.
    "admin.2fa_code_issued",
    "admin.2fa_enabled",
    "admin.2fa_reset",
    "admin.2fa_recovery_code_used",
    "admin.2fa_recovery_codes_regenerated",
    "totp_key.rotate",
]
AuditTargetType = Literal[
    "user", "link", "message", "domain", "api_key", "clicks", "blocked_domain"
]
# Shown as the actor of entries written by the owner's server command.
CLI_ACTOR_LABEL = "Owner server command"


def record_action(
    db: AsyncSession,
    actor: User,
    action: AuditAction,
    *,
    target_type: AuditTargetType,
    target_id: int,
    target_label: str,
    details: dict[str, Any] | None = None,
) -> None:
    """Add one log entry to the session. `details` must never hold passwords or tokens."""
    db.add(
        AdminActivityLog(
            admin_id=actor.id,
            admin_email=actor.email,
            admin_role=actor.role,
            action=action,
            target_type=target_type,
            target_id=target_id,
            target_label=target_label[:255],
            details=details or {},
        )
    )


def record_owner_command(
    db: AsyncSession, action: AuditAction, target: User, details: dict[str, Any]
) -> None:
    """Log a change made with `python -m app.cli`, which has no admin account behind it."""
    _add_owner_entry(db, action, "user", target.id, target.email, details)


def record_owner_cleanup(
    db: AsyncSession,
    action: AuditAction,
    *,
    target_type: AuditTargetType,
    target_label: str,
    details: dict[str, Any],
) -> None:
    """Log a clean-up run by `python -m app.cli` that has no single target row (id 0)."""
    _add_owner_entry(db, action, target_type, 0, target_label, details)


def _add_owner_entry(
    db: AsyncSession,
    action: AuditAction,
    target_type: AuditTargetType,
    target_id: int,
    target_label: str,
    details: dict[str, Any],
) -> None:
    db.add(
        AdminActivityLog(
            admin_id=None,
            admin_email=CLI_ACTOR_LABEL,
            admin_role=CLI_ACTOR_ROLE,
            action=action,
            target_type=target_type,
            target_id=target_id,
            target_label=target_label[:255],
            details=details,
        )
    )

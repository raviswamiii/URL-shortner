"""Administrative activity log (ADR-014).

Entries are added to the same session as the change they describe, so both are committed, or
rolled back, together. The table is append-only: a database trigger rejects UPDATE and DELETE.
"""

from typing import Any, Literal

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AdminActivityLog, User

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
]
AuditTargetType = Literal["user", "link", "message"]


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

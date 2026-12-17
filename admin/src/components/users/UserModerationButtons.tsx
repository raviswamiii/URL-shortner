"use client";

import { useAdminAccount } from "@/components/auth/AdminAuthProvider";
import type { PendingAction } from "@/components/panel/ConfirmDialog";
import { buttonClass } from "@/components/ui/styles";
import type { AdminUser } from "@/lib/admin";
import { moderationBlocker } from "@/lib/permissions";
import { blockUserAction, deleteUserAction, unblockUserAction } from "./userActions";

/** Block or unblock and delete, for accounts the signed-in admin may moderate. Renders nothing otherwise. */
export function UserModerationButtons({ user, onAction }: { user: AdminUser; onAction: (action: PendingAction) => void }) {
  const viewer = useAdminAccount();
  if (moderationBlocker(viewer, user)) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {user.state === "blocked" ? (
        <button type="button" onClick={() => onAction(unblockUserAction(user))} className={buttonClass("secondary", "sm")}>
          Unblock
        </button>
      ) : (
        <button type="button" onClick={() => onAction(blockUserAction(user))} className={buttonClass("secondary", "sm")}>
          Block
        </button>
      )}
      <button type="button" onClick={() => onAction(deleteUserAction(user))} className={buttonClass("danger", "sm")}>
        Delete
      </button>
    </div>
  );
}

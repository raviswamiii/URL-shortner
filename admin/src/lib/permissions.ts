/**
 * What the panel offers to the signed-in admin. These mirror the backend's rules
 * (`_ensure_can_moderate` and `change_role` in backend/app/admin/routes.py), which are the ones
 * that count: the panel only hides buttons the server would refuse.
 */
import type { AdminUser } from "./admin";
import type { AdminAccount } from "./auth";

/** Why the viewer can't block, unblock or delete this account, or null when they can. */
export function moderationBlocker(viewer: AdminAccount, target: AdminUser): string | null {
  if (target.id === viewer.id) return "This is your own account.";
  if (target.role === "super_admin") return "Super admin accounts can only be changed with the owner's server command.";
  if (target.role === "admin" && viewer.role !== "super_admin") return "Only a super admin can manage admin accounts.";
  if (target.state === "deleted") return "This account was deleted.";
  return null;
}

/** Why the viewer can't change this account's role, or null when they can. */
export function roleChangeBlocker(viewer: AdminAccount, target: AdminUser): string | null {
  if (viewer.role !== "super_admin") return "Only a super admin can change roles.";
  if (target.id === viewer.id) return "You can't change your own role.";
  if (target.role === "super_admin") return "Super admin roles change only with the owner's server command.";
  if (target.state === "deleted") return "This account was deleted.";
  if (target.state === "blocked") return "Unblock this account before changing its role.";
  return null;
}

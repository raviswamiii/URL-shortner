import type { AuthUser } from "@/lib/auth";
import { buttonClass, cardClass } from "@/components/ui/styles";

/** Who is signed in, with a log-out button. Sits at the top of the dashboard's side column. */
export function AccountCard({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";
  return (
    <div className={`${cardClass} p-5 shadow-hard`}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-line bg-accent font-display text-xl font-bold text-accent-contrast"
        >
          {initial}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Signed in as</p>
          <p className="truncate font-display text-lg font-bold">{user.name}</p>
          <p className="truncate text-sm text-muted" title={user.email}>
            {user.email}
          </p>
        </div>
      </div>
      <button type="button" onClick={onLogout} className={`${buttonClass("secondary", "sm")} mt-5 w-full`}>
        Log out
      </button>
    </div>
  );
}

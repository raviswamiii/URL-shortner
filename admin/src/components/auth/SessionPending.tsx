import { formCardClass } from "@/components/forms/fields";
import type { AuthStatus } from "./AdminAuthProvider";

/** What a sign-in step page shows while the session is checked or the visitor is sent elsewhere. */
export function SessionPending({ status }: { status: AuthStatus }) {
  return (
    <div className={formCardClass}>
      <p role="status" className="text-sm text-muted">
        {status === "unavailable"
          ? "Couldn't reach the backend. Reload the page to try again."
          : status === "loading"
            ? "Checking your session..."
            : "Redirecting..."}
      </p>
    </div>
  );
}

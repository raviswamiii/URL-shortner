"use client";

import { useDashboard } from "./DashboardContext";
import { ExpiryDefaultsCard } from "./ExpiryDefaultsCard";

/** Settings page: account-wide preferences. For now, the default expiration of new links. */
export function SettingsView() {
  const { handleSessionExpired } = useDashboard();
  return (
    <div className="max-w-2xl">
      <ExpiryDefaultsCard onSessionExpired={handleSessionExpired} />
    </div>
  );
}

"use client";

import { ChangePasswordCard } from "./ChangePasswordCard";
import { useDashboard } from "./DashboardContext";
import { ExpiryDefaultsCard } from "./ExpiryDefaultsCard";

/** Settings page: account-wide preferences and the account password. */
export function SettingsView() {
  const { handleSessionExpired } = useDashboard();
  return (
    <div className="max-w-2xl space-y-6">
      <ExpiryDefaultsCard onSessionExpired={handleSessionExpired} />
      <ChangePasswordCard onSessionExpired={handleSessionExpired} />
    </div>
  );
}

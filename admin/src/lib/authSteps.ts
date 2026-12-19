/**
 * The steps between signing in and the panel (ADR-023): a new admin first replaces their temporary
 * password, then sets up two-factor authentication with a setup code; after that, every sign-in asks
 * for a code from the authenticator app. Pure functions, so they can be unit tested.
 */

/** Which 2FA step the session is at; only `verified` opens the panel. From `GET /admin/me`. */
export type TwoFactorState = "setup_required" | "code_required" | "verified";

export type AuthStepAccount = { must_change_password: boolean; two_factor: TwoFactorState };

export const CHANGE_PASSWORD_PATH = "/change-password";
export const TWO_FACTOR_SETUP_PATH = "/two-factor/setup";
export const TWO_FACTOR_CODE_PATH = "/two-factor";

/** Where the account must go before it can use the panel, or null when it may use it now. */
export function nextAuthStep(account: AuthStepAccount): string | null {
  if (account.must_change_password) return CHANGE_PASSWORD_PATH;
  if (account.two_factor === "setup_required") return TWO_FACTOR_SETUP_PATH;
  if (account.two_factor === "code_required") return TWO_FACTOR_CODE_PATH;
  return null;
}

/** Recovery codes are 20 hex characters, shown as `xxxxx-xxxxx-xxxxx-xxxxx`; TOTP codes are 6 digits. Keep in step with backend/app/two_factor.py. */
export function looksLikeTwoFactorCode(value: string): boolean {
  const compact = value.replace(/[\s-]/g, "");
  return /^[0-9]{6}$/.test(compact) || /^[0-9a-fA-F]{20}$/.test(compact);
}

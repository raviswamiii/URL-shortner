// Copied from frontend/src/lib/email.ts. Keep the two copies in sync (ADR-014).
/**
 * Basic shape check for an email address: something@domain.tld with no spaces.
 * It catches typos in forms; it cannot prove that the address exists.
 */
export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** The longest address the backend accepts (MAX_URL_LENGTH in backend/app/shortener.py). */
export const MAX_REDIRECT_URL_LENGTH = 2048;

export type RedirectCheck = { ok: true; url: string | null } | { ok: false; error: string };

function refuse(error: string): RedirectCheck {
  return { ok: false, error };
}

/**
 * Checks a branded domain's root or not-found redirect the way the backend will: the link
 * destination rules (validate_destination_url) plus its loop rule (no address on the domain itself).
 * An empty field turns the redirect off. The backend still decides.
 */
export function checkRedirectUrl(raw: string, domainHostname: string): RedirectCheck {
  const value = raw.trim();
  if (!value) return { ok: true, url: null };
  if (value.length > MAX_REDIRECT_URL_LENGTH) {
    return refuse(`Use an address of ${MAX_REDIRECT_URL_LENGTH} characters or fewer.`);
  }
  if (/[\s\u0000-\u001f]/.test(value)) return refuse("Remove the spaces from the address.");

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return refuse("Enter a full address, like https://yourbrand.com/.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return refuse("The address must start with http:// or https://.");
  }
  if (url.username || url.password) return refuse("Remove the user name and password from the address.");

  // URL gives the hostname lowercase, with international names in their xn-- form, like the backend.
  const host = url.hostname;
  if (!host.includes(".") || host.startsWith(".") || host.endsWith(".")) {
    return refuse("Enter a valid domain name, like https://yourbrand.com/.");
  }
  if (host === domainHostname) {
    return refuse(`Choose an address outside ${domainHostname}, or visitors would be sent round in a loop.`);
  }
  return { ok: true, url: value };
}

/**
 * Checks a branded domain as it is typed, with the backend's rules (backend/app/domains/hostnames.py),
 * so most mistakes show before anything is sent. The backend still decides.
 * No "@/" imports: `npm test` runs this file directly in Node.
 */

// Special-use names no public DNS can answer for, so they can never be verified.
const RESERVED_TLDS = new Set(["localhost", "local", "test", "invalid", "example", "internal", "arpa", "onion", "alt"]);
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;
const MAX_INPUT_LENGTH = 300;
const MAX_HOSTNAME_LENGTH = 253;

export type DomainCheck = { ok: true; hostname: string } | { ok: false; error: string };

type CheckOptions = {
  /** The app's own hosts; they and their subdomains can't be connected. */
  ownHosts?: readonly string[];
  siteName: string;
};

function fail(error: string): DomainCheck {
  return { ok: false, error };
}

/** The domain as the backend stores it (lowercase, international names in xn-- form), or why not. */
export function checkDomainInput(raw: string, { ownHosts = [], siteName }: CheckOptions): DomainCheck {
  let value = raw.trim();
  if (!value) return fail("Enter a domain, like go.yourbrand.com.");
  if (value.length > MAX_INPUT_LENGTH) return fail("That domain is too long.");
  // People paste addresses, so a scheme and one trailing slash are fine.
  const scheme = /^https?:\/\//i.exec(value);
  if (scheme) value = value.slice(scheme[0].length);
  if (value.endsWith("/")) value = value.slice(0, -1);
  if (/[\s/\\?#@:[\]%]/.test(value)) {
    return fail("Enter only the domain, without a path or port, like go.yourbrand.com.");
  }
  if (value.endsWith(".")) value = value.slice(0, -1);
  if (!value || value.startsWith(".") || value.includes("..")) return fail("That isn't a valid domain name.");

  let hostname: string;
  try {
    // The URL parser lowercases the name and converts international names to their xn-- form.
    hostname = new URL(`http://${value}`).hostname;
  } catch {
    return fail("That isn't a valid domain name.");
  }

  if (hostname.length > MAX_HOSTNAME_LENGTH) return fail("That domain is too long.");
  const labels = hostname.split(".");
  if (labels.length < 2) return fail("Enter a full domain, like go.yourbrand.com.");
  if (!labels.every((label) => LABEL.test(label))) {
    return fail(
      "A domain can use only letters, digits, hyphens and dots, and no part of it can start or end with a hyphen.",
    );
  }
  const tld = labels[labels.length - 1];
  // The last part must look like a real ending; this also rules out IP addresses.
  if (!TLD.test(tld)) return fail("That isn't a valid domain name.");
  if (RESERVED_TLDS.has(tld)) return fail("That domain only works on private networks, so it can't be verified.");
  if (ownHosts.some((host) => hostname === host || hostname.endsWith(`.${host}`))) {
    return fail(`That domain belongs to ${siteName} and can't be connected.`);
  }
  return { ok: true, hostname };
}

/** Hostnames of the given addresses, skipping any that don't parse. */
export function hostsOf(urls: readonly string[]): string[] {
  return urls.flatMap((url) => {
    try {
      return [new URL(url).hostname];
    } catch {
      return [];
    }
  });
}

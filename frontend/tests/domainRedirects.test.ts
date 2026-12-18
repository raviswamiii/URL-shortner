/**
 * Unit tests for the branded domain redirect check on the Domains page. The rules mirror the
 * backend's (backend/tests/test_domains.py, "Domain redirects"); the backend still decides.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { checkRedirectUrl, MAX_REDIRECT_URL_LENGTH } from "../src/lib/domainRedirects.ts";

const DOMAIN = "go.brand.com";

function errorOf(raw: string, domain = DOMAIN): string {
  const result = checkRedirectUrl(raw, domain);
  assert.ok(!result.ok, `expected ${raw} to be refused`);
  return result.error;
}

describe("checkRedirectUrl", () => {
  test("an empty field turns the redirect off", () => {
    assert.deepEqual(checkRedirectUrl("", DOMAIN), { ok: true, url: null });
    assert.deepEqual(checkRedirectUrl("   ", DOMAIN), { ok: true, url: null });
  });

  test("accepts web addresses elsewhere and trims them", () => {
    assert.deepEqual(checkRedirectUrl("  https://www.brand.com/  ", DOMAIN), {
      ok: true,
      url: "https://www.brand.com/",
    });
    assert.deepEqual(checkRedirectUrl("http://brand.com/help?from=short", DOMAIN), {
      ok: true,
      url: "http://brand.com/help?from=short",
    });
    // The parent domain or another subdomain is a different host, so there's no loop.
    assert.equal(checkRedirectUrl("https://brand.com/", DOMAIN).ok, true);
    assert.equal(checkRedirectUrl("https://links.go.brand.com/", DOMAIN).ok, true);
  });

  test("refuses what the backend refuses for link destinations", () => {
    assert.match(errorOf("javascript:alert(1)"), /http:\/\/ or https:\/\//);
    assert.match(errorOf("ftp://files.brand.com/"), /http:\/\/ or https:\/\//);
    assert.match(errorOf("www.brand.com"), /full address/);
    assert.match(errorOf("https://someone@brand.com/"), /user name and password/);
    assert.match(errorOf("https://brand.com/a b"), /spaces/);
    assert.match(errorOf("https://localhost/"), /valid domain/);
    assert.match(errorOf("https://brand.com./"), /valid domain/);
    assert.match(errorOf(`https://brand.com/${"a".repeat(MAX_REDIRECT_URL_LENGTH)}`), /2048 characters/);
  });

  test("refuses addresses on the domain itself, whatever the case, port or path", () => {
    for (const raw of ["https://go.brand.com/", "http://GO.Brand.com/x", "https://go.brand.com:8443/y"]) {
      assert.match(errorOf(raw), /outside go\.brand\.com/, raw);
    }
  });

  test("compares international names in their xn-- form, as the domain is stored", () => {
    assert.match(errorOf("https://münchen.de/", "xn--mnchen-3ya.de"), /loop/);
  });
});

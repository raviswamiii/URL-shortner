/**
 * Unit tests for the branded domain check on the Domains page. The rules mirror the backend's
 * (backend/tests/test_domain_names.py); the backend still decides.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { checkDomainInput, hostsOf } from "../src/lib/domainName.ts";

const options = { ownHosts: ["shrto9.com", "localhost"], siteName: "SHRTO9" };

function hostnameOf(raw: string): string {
  const result = checkDomainInput(raw, options);
  assert.ok(result.ok, `expected ${raw} to be accepted`);
  return result.hostname;
}

function errorOf(raw: string): string {
  const result = checkDomainInput(raw, options);
  assert.ok(!result.ok, `expected ${raw} to be refused`);
  return result.error;
}

describe("checkDomainInput", () => {
  test("accepts domains and normalizes them as the backend stores them", () => {
    assert.equal(hostnameOf("go.brand.com"), "go.brand.com");
    assert.equal(hostnameOf("  GO.Brand.COM  "), "go.brand.com");
    assert.equal(hostnameOf("https://go.brand.com/"), "go.brand.com");
    assert.equal(hostnameOf("http://go.brand.com"), "go.brand.com");
    assert.equal(hostnameOf("go.brand.com."), "go.brand.com");
    assert.equal(hostnameOf("brand.co.uk"), "brand.co.uk");
    assert.equal(hostnameOf("münchen.de"), "xn--mnchen-3ya.de");
    assert.equal(hostnameOf("notshrto9.com"), "notshrto9.com");
  });

  test("refuses paths, ports, credentials and spaces", () => {
    for (const raw of ["go.brand.com/launch", "go.brand.com:8443", "user@go.brand.com", "go brand.com", "[::1]"]) {
      assert.match(errorOf(raw), /without a path or port/, raw);
    }
  });

  test("refuses names that aren't public domains", () => {
    assert.match(errorOf(""), /Enter a domain/);
    assert.match(errorOf("brand"), /full domain/);
    assert.match(errorOf("192.168.1.10"), /valid domain/);
    assert.match(errorOf("go..brand.com"), /valid domain/);
    assert.match(errorOf("brand.c"), /valid domain/);
    assert.match(errorOf("-go.brand.com"), /hyphen/);
    assert.match(errorOf("go_x.brand.com"), /hyphen/);
    assert.match(errorOf(`${"a".repeat(64)}.com`), /hyphen|valid domain/);
    assert.match(errorOf("x".repeat(301)), /too long/);
    assert.match(errorOf("printer.local"), /private networks/);
    assert.match(errorOf("go.brand.test"), /private networks/);
  });

  test("refuses the site's own hosts and their subdomains", () => {
    assert.match(errorOf("shrto9.com"), /belongs to SHRTO9/);
    assert.match(errorOf("go.shrto9.com"), /belongs to SHRTO9/);
  });
});

describe("hostsOf", () => {
  test("keeps the hostnames of valid addresses only", () => {
    assert.deepEqual(hostsOf(["http://localhost:3000", "https://shrto9.com/x", "not a url"]), [
      "localhost",
      "shrto9.com",
    ]);
  });
});

/** Unit tests for the steps between signing in and the panel (password change, then 2FA). */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  CHANGE_PASSWORD_PATH,
  TWO_FACTOR_CODE_PATH,
  TWO_FACTOR_SETUP_PATH,
  looksLikeTwoFactorCode,
  nextAuthStep,
} from "../src/lib/authSteps.ts";

describe("nextAuthStep", () => {
  test("a temporary password comes first, before any 2FA step", () => {
    for (const two_factor of ["setup_required", "code_required", "verified"] as const) {
      assert.equal(nextAuthStep({ must_change_password: true, two_factor }), CHANGE_PASSWORD_PATH);
    }
  });

  test("then 2FA setup, then the code, then the panel", () => {
    assert.equal(nextAuthStep({ must_change_password: false, two_factor: "setup_required" }), TWO_FACTOR_SETUP_PATH);
    assert.equal(nextAuthStep({ must_change_password: false, two_factor: "code_required" }), TWO_FACTOR_CODE_PATH);
    assert.equal(nextAuthStep({ must_change_password: false, two_factor: "verified" }), null);
  });
});

describe("looksLikeTwoFactorCode", () => {
  test("accepts authenticator codes and recovery codes as people type them", () => {
    for (const value of [
      "123456",
      "123 456",
      "abcde-12345-67890-fedcb",
      "ABCDE1234567890FEDCB",
      " abcde 12345 67890 fedcb ",
    ]) {
      assert.equal(looksLikeTwoFactorCode(value), true, value);
    }
  });

  test("refuses anything else", () => {
    for (const value of ["", "12345", "1234567", "abcdef", "abcde-12345", "ghijk-12345-67890-fedcb", "abcde-12345-67890-fedc"]) {
      assert.equal(looksLikeTwoFactorCode(value), false, value);
    }
  });
});

/**
 * Unit tests for the API key name check on the API keys page. The rules mirror the backend's
 * (backend/app/api_keys/schemas.py and backend/tests/test_api_keys.py); the backend still decides.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { checkApiKeyName, MAX_API_KEY_NAME_LENGTH } from "../src/lib/apiKeyName.ts";

describe("checkApiKeyName", () => {
  test("collapses whitespace like the backend", () => {
    assert.deepEqual(checkApiKeyName("  Zapier   sync "), { ok: true, name: "Zapier sync" });
    assert.deepEqual(checkApiKeyName("CI\tdeploy\nbot"), { ok: true, name: "CI deploy bot" });
  });

  test("needs a name", () => {
    for (const raw of ["", "   ", "\n\t"]) {
      assert.equal(checkApiKeyName(raw).ok, false, JSON.stringify(raw));
    }
  });

  test("allows up to 60 characters, counted as characters", () => {
    assert.equal(checkApiKeyName("x".repeat(MAX_API_KEY_NAME_LENGTH)).ok, true);
    assert.deepEqual(checkApiKeyName("x".repeat(MAX_API_KEY_NAME_LENGTH + 1)), {
      ok: false,
      error: "Use 60 characters or fewer.",
    });
    // 60 emoji are 120 UTF-16 units but 60 characters, which the backend accepts.
    assert.equal(checkApiKeyName("🔑".repeat(MAX_API_KEY_NAME_LENGTH)).ok, true);
  });
});

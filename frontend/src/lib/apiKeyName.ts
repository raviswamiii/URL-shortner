/**
 * The name rules for an API key, as the backend applies them (backend/app/api_keys/schemas.py),
 * so the form can explain a problem before sending. The backend still decides.
 */
export const MAX_API_KEY_NAME_LENGTH = 60;

export type ApiKeyNameCheck = { ok: true; name: string } | { ok: false; error: string };

/** Collapses runs of whitespace like the backend, then checks the length. */
export function checkApiKeyName(raw: string): ApiKeyNameCheck {
  const name = raw.split(/\s+/).filter(Boolean).join(" ");
  if (!name) {
    return { ok: false, error: "Give the key a name, such as the app that will use it." };
  }
  // Counted in characters, as Python does, not in UTF-16 units.
  if ([...name].length > MAX_API_KEY_NAME_LENGTH) {
    return { ok: false, error: `Use ${MAX_API_KEY_NAME_LENGTH} characters or fewer.` };
  }
  return { ok: true, name };
}

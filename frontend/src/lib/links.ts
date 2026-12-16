import { siteConfig } from "@/config/site";

export interface ShortenedLink {
  id: number;
  short_code: string;
  short_url: string;
  url: string;
  created_at: string;
}

interface ValidationDetailItem {
  msg?: unknown;
}

function extractApiErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || !("detail" in payload)) {
    return null;
  }

  const { detail } = payload as { detail: unknown };
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as ValidationDetailItem;
    if (typeof first?.msg === "string" && first.msg.trim()) {
      // Pydantic v2 prefixes ValueError messages with "Value error, ".
      return first.msg.replace(/^Value error,\s*/i, "");
    }
  }
  return null;
}

/** Sends a validated long URL to the FastAPI backend and returns the created short link. */
export async function createShortLink(url: string): Promise<ShortenedLink> {
  let response: Response;
  try {
    response = await fetch(`${siteConfig.apiUrl}/api/v1/links`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
  } catch {
    throw new Error("Couldn't reach the shortening service. Make sure the backend is running and try again.");
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(extractApiErrorMessage(payload) ?? "Couldn't shorten that link right now. Please try again.");
  }

  return payload as ShortenedLink;
}

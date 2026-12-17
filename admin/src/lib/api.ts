// Copied from frontend/src/lib/api.ts. Keep the two copies in sync (ADR-014).
import { siteConfig } from "@/config/site";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** True when the backend rejected the request because the session is missing or expired. */
export function isSessionExpired(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

function readCsrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("shrto9_csrf="));
  if (!match) return null;
  return decodeURIComponent(match.slice("shrto9_csrf=".length));
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken ?? readCsrfCookie();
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
      return first.msg.replace(/^Value error,\s*/i, "");
    }
  }
  return null;
}

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  fallbackError?: string;
};

/** Sends a credentialed JSON request to the FastAPI backend with CSRF protection on mutations. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, fallbackError = "Something went wrong. Please try again." } = options;
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (method !== "GET") {
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      headers["X-CSRF-Token"] = csrfToken;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${siteConfig.apiUrl}${path}`, {
      method,
      headers,
      credentials: "include",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      "Couldn't reach the backend service. Make sure the server is running and try again.",
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new ApiError(response.status, extractApiErrorMessage(payload) ?? fallbackError);
  }

  return payload as T;
}

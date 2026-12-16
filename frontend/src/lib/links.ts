import { apiRequest } from "./api";

export interface ShortenedLink {
  id: number;
  short_code: string;
  short_url: string;
  url: string;
  user_id: number | null;
  created_at: string;
}

/** Sends a validated long URL to the FastAPI backend and returns the created short link. */
export async function createShortLink(url: string): Promise<ShortenedLink> {
  return apiRequest<ShortenedLink>("/api/v1/links", {
    method: "POST",
    body: { url },
    fallbackError: "Couldn't shorten that link right now. Please try again.",
  });
}

/** Loads short links owned by the currently authenticated user. */
export async function listMyLinks(): Promise<ShortenedLink[]> {
  return apiRequest<ShortenedLink[]>("/api/v1/links", {
    fallbackError: "Couldn't load your saved links right now.",
  });
}

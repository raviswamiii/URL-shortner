import { apiRequest } from "./api";

export interface ContactMessage {
  name: string;
  email: string;
  topic: string;
  message: string;
}

/** Sends a Contact page message to the team. No account is needed; the backend limits how often. */
export async function sendContactMessage(contactMessage: ContactMessage): Promise<void> {
  await apiRequest<{ status: "received" }>("/api/v1/contact", {
    method: "POST",
    body: contactMessage,
    fallbackError: "Couldn't send your message right now. Please try again.",
  });
}

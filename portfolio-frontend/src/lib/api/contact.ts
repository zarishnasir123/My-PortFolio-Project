import { duration } from "@/lib/format";
import type { Answer } from "@/lib/story/signals";
import type { ContactErrors } from "@/lib/validation/contact";
import type { ContactMessage } from "@/types/api";

import { readErrors } from "./errors";

/** The free host may need some seconds to wake Django up. */
const TIMEOUT_MS = 40_000;

export interface ContactResult {
  isSent: boolean;
  /** What is wrong with each field, and what else the visitor should know. */
  fields: ContactErrors;
  message: string | null;
  /** What the server said, word for word. Null when it did not say anything. */
  answer: Answer | null;
}

/**
 * Sends a message from the browser straight to Django.
 *
 * It does not go through this site's server on purpose: Django allows a few messages per
 * day and address, and all visitors would then share the address of the server. For this
 * the address of this site has to be in CORS_ALLOWED_ORIGINS of the backend.
 */
export async function sendContactMessage(
  apiUrl: string,
  values: ContactMessage,
  /** The hidden field that only bots fill in. Django throws such a message away. */
  website: string,
): Promise<ContactResult> {
  let response: Response;
  try {
    response = await fetch(`${apiUrl}/api/v1/contact/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ...values, website }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return failed("Your message did not get through. Please check your connection and try again.");
  }
  const body: unknown = await response.json().catch(() => null);
  const answer = { status: response.status, body };
  if (response.ok) return { isSent: true, fields: {}, message: null, answer };

  if (response.status === 429) {
    const seconds = Number(response.headers.get("Retry-After"));
    const wait = seconds > 0 ? `in ${duration(seconds)}` : "later";
    return failed(`Too many messages were sent today. Please try again ${wait}, or write an email.`, answer);
  }
  if (response.status === 400) {
    const { fields, form } = readErrors(body);
    return { isSent: false, fields, message: form, answer };
  }
  return failed("Something went wrong on the server. Please try again in a moment, or write an email.", answer);
}

function failed(message: string, answer: Answer | null = null): ContactResult {
  return { isSent: false, fields: {}, message, answer };
}

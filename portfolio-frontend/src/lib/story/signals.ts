import type { ContactMessage } from "@/types/api";

import { createStore } from "../store.ts";

/** What the rest of the page tells the story. It works the same when no story is playing. */

/** The request that a visitor follows through a project after pressing its button. */
export interface RunningRequest {
  /** The slug of the project. */
  project: string;
  step: number;
}

export const runningRequest = createStore<RunningRequest | null>(null);

/** What the API has answered: the number of HTTP, and the JSON. */
export interface Answer {
  status: number;
  body: unknown;
}

/** The message that a visitor is writing at this moment. */
export interface ContactDraft {
  message: ContactMessage;
  /** The field that they are in. */
  field: keyof ContactMessage | null;
  /** What has become of it. Null while they are still writing. */
  answer: Answer | "sending" | null;
}

export const EMPTY_DRAFT: ContactDraft = {
  message: { name: "", email: "", subject: "", message: "" },
  field: null,
  answer: null,
};

export const contactDraft = createStore<ContactDraft>(EMPTY_DRAFT);

/** Where in the window the button was, in pixels, when the last message was sent with it. */
export const sentMail = createStore<{ x: number; y: number } | null>(null);

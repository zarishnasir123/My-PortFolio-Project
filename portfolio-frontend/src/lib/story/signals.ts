import type { ContactMessage } from "@/types/api";

import { createStore } from "../store.ts";

/** What the rest of the page tells the story. It works the same when no story is playing. */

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

/** How often somebody has pressed the cat on her hoodie. */
export const catPets = createStore(0);

/** What the cat says to it. The laptop beside her shows it for a while. */
export const catAnswer = createStore<Answer | null>(null);

/** What holds the button for the cat. The 3D scene lays it over the print. */
export const catButton = createStore<HTMLElement | null>(null);

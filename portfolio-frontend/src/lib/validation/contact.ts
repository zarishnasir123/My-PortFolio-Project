import type { ContactMessage } from "@/types/api";

/** The same limits as in apps/contact/models.py. Django checks them again. */
export const CONTACT_LIMITS = { name: 100, email: 254, subject: 150, message: 3000 } as const;

export type ContactField = keyof ContactMessage;
export type ContactErrors = Partial<Record<ContactField, string>>;

const MISSING: Record<ContactField, string> = {
  name: "Please enter your name.",
  email: "Please enter your email address, so that I can answer.",
  subject: "Please enter a subject.",
  message: "Please write a message.",
};

/** What is wrong with a message, before it is sent. An empty object means nothing. */
export function validateContact(values: ContactMessage): ContactErrors {
  const errors: ContactErrors = {};

  for (const field of Object.keys(MISSING) as ContactField[]) {
    const value = values[field].trim();
    if (!value) errors[field] = MISSING[field];
    else if (value.length > CONTACT_LIMITS[field]) {
      errors[field] = `Please use at most ${CONTACT_LIMITS[field]} characters.`;
    }
  }
  // Only the shape. Whether the address exists is something nobody can tell from here.
  if (!errors.email && !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(values.email.trim())) {
    errors.email = "This does not look like an email address. An example: name@example.com";
  }
  return errors;
}

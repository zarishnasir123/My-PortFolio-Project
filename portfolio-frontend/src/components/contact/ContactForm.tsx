"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type SyntheticEvent } from "react";

import { Button } from "@/components/ui/Button";
import { sendContactMessage } from "@/lib/api/contact";
import { contactDraft, EMPTY_DRAFT, sentMail } from "@/lib/story/signals";
import {
  CONTACT_LIMITS,
  validateContact,
  type ContactErrors,
  type ContactField,
} from "@/lib/validation/contact";

import styles from "./ContactForm.module.css";

const FIELDS: { name: ContactField; label: string; type?: string; autoComplete?: string }[] = [
  { name: "name", label: "Name", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "subject", label: "Subject" },
  { name: "message", label: "Message" },
];

/** After this time the visitor should know why nothing happens yet. */
const SLOW_MS = 5000;

type State = "writing" | "sending" | "sent";

export default function ContactForm({ apiUrl }: { apiUrl: string }) {
  const [state, setState] = useState<State>("writing");
  const [errors, setErrors] = useState<ContactErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [isSlow, setIsSlow] = useState(false);
  const [height, setHeight] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);

  // The button that had the focus is gone now, so the confirmation takes it. On a phone the
  // form was longer than the window, and the desk that the message lands on is above it.
  useEffect(() => {
    if (state !== "sent") return;
    confirmation.current?.focus({ preventScroll: true });
    confirmation.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [state]);

  // Nobody else gets to see what was written here.
  useEffect(() => () => contactDraft.set(EMPTY_DRAFT), []);

  // After a failed try, the first field that needs a change gets the focus.
  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [errors]);

  // The laptop of the story shows the request that comes out of it, letter by letter. The
  // last answer stays there until the visitor changes something.
  const show = (event: SyntheticEvent<HTMLFormElement>) => {
    const { name } = event.target as HTMLInputElement;
    contactDraft.set({
      message: readForm(event.currentTarget).message,
      field: FIELDS.find((field) => field.name === name)?.name ?? null,
      answer: event.type === "input" ? null : contactDraft.get().answer,
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === "sending") return;

    const { message: values, website } = readForm(event.currentTarget);

    const found = validateContact(values);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length > 0) return;

    setState("sending");
    contactDraft.set({ message: values, field: null, answer: "sending" });
    const slow = window.setTimeout(() => setIsSlow(true), SLOW_MS);
    const result = await sendContactMessage(apiUrl, values, website);
    window.clearTimeout(slow);
    setIsSlow(false);
    contactDraft.set({ message: values, field: null, answer: result.answer });

    if (result.isSent) {
      const button = form.current?.querySelector("[type=submit]")?.getBoundingClientRect();
      if (button) sentMail.set({ x: button.x + button.width / 2, y: button.y + button.height / 2 });
      setHeight(form.current?.offsetHeight ?? 0);
      setState("sent");
      return;
    }
    setState("writing");
    setErrors(result.fields);
    setFailure(result.message);
  };

  if (state === "sent") {
    return (
      <div
        ref={confirmation}
        className={styles.sent}
        style={{ "--form-height": `${height}px` } as CSSProperties}
        tabIndex={-1}
        role="status"
        data-sent
      >
        <code>201 Created</code>
        <p className={styles.thanks}>Thank you. Your message has arrived.</p>
        <button
          type="button"
          className={styles.again}
          onClick={() => {
            setState("writing");
            contactDraft.set(EMPTY_DRAFT);
          }}
        >
          Write another one
        </button>
      </div>
    );
  }

  return (
    // The browser's own messages stay off, because they cover each other and vanish.
    <form ref={form} className={styles.form} onSubmit={submit} onInput={show} onFocus={show} noValidate>
      {FIELDS.map(({ name, label, type = "text", autoComplete }) => {
        const error = errors[name];
        const shared = {
          id: `contact-${name}`,
          name,
          maxLength: CONTACT_LIMITS[name],
          required: true,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": error ? `contact-${name}-error` : undefined,
        };
        return (
          <div key={name} className={styles.field}>
            <label htmlFor={shared.id}>{label}</label>
            {name === "message" ? (
              <textarea rows={5} {...shared} />
            ) : (
              <input type={type} autoComplete={autoComplete} {...shared} />
            )}
            {error && (
              <p id={`contact-${name}-error`} className={styles.error}>
                {error}
              </p>
            )}
          </div>
        );
      })}

      {/* Out of sight and out of the order of the Tab key. A person never gets here. */}
      <div className={styles.trap} aria-hidden>
        <label htmlFor="contact-website">Leave this empty</label>
        <input id="contact-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <div className={styles.end}>
        <Button type="submit" aria-disabled={state === "sending" || undefined} className={styles.send}>
          {state === "sending" ? "Sending…" : "Send message"}
        </Button>
        <p role="status" className={failure ? styles.error : styles.note}>
          {failure ?? (isSlow ? "The server is waking up. This can take a few seconds." : "")}
        </p>
      </div>
    </form>
  );
}

function readForm(form: HTMLFormElement) {
  const data = new FormData(form);
  const read = (name: string) => String(data.get(name) ?? "").trim();
  return {
    message: {
      name: read("name"),
      email: read("email"),
      subject: read("subject"),
      message: read("message"),
    },
    website: read("website"),
  };
}

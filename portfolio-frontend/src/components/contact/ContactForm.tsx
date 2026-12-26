"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FormEvent,
  type SyntheticEvent,
} from "react";
import { flushSync } from "react-dom";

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

/** Nothing to listen to: the answer changes once, when the page starts. */
const never = () => () => {};

type State = "writing" | "sending" | "sent";

export default function ContactForm({ apiUrl }: { apiUrl: string }) {
  const [state, setState] = useState<State>("writing");
  const [errors, setErrors] = useState<ContactErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [isSlow, setIsSlow] = useState(false);
  const [height, setHeight] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  // Before the scripts have started, the browser would send the form its own way: the message
  // would stand in the address of the page and would never arrive.
  const isReady = useSyncExternalStore(never, () => true, () => false);

  // On the way back to this page, what somebody has written is still in the form. After they
  // have left it, nobody else gets to see it.
  useEffect(() => {
    if (form.current) contactDraft.set({ ...EMPTY_DRAFT, message: readForm(form.current).message });
    return () => contactDraft.set(EMPTY_DRAFT);
  }, []);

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

  // Here and below the focus moves right after the click, and not in an effect: effects run
  // again on the way back to this page, and would pull the window down to the form.
  const refuse = (fields: ContactErrors, message: string | null) => {
    flushSync(() => {
      setState("writing");
      setErrors(fields);
      setFailure(message);
    });
    // The first field that needs a change.
    form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === "sending") return;

    const { message: values, website } = readForm(event.currentTarget);

    const found = validateContact(values);
    if (Object.keys(found).length > 0) {
      refuse(found, null);
      return;
    }

    setErrors({});
    setFailure(null);
    setState("sending");
    contactDraft.set({ message: values, field: null, answer: "sending" });
    const slow = window.setTimeout(() => setIsSlow(true), SLOW_MS);
    const result = await sendContactMessage(apiUrl, values, website);
    window.clearTimeout(slow);
    setIsSlow(false);
    contactDraft.set({ message: values, field: null, answer: result.answer });

    if (!result.isSent) {
      refuse(result.fields, result.message);
      return;
    }
    const button = form.current?.querySelector("[type=submit]")?.getBoundingClientRect();
    if (button) sentMail.set({ x: button.x + button.width / 2, y: button.y + button.height / 2 });
    flushSync(() => {
      setHeight(form.current?.offsetHeight ?? 0);
      setState("sent");
    });
    // The button that had the focus is gone now, so the confirmation takes it. On a phone the
    // form was longer than the window, and the desk that the message lands on is above it.
    confirmation.current?.focus({ preventScroll: true });
    confirmation.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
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
            contactDraft.set(EMPTY_DRAFT);
            // This button is gone then, so the first field takes the focus.
            flushSync(() => setState("writing"));
            form.current?.querySelector("input")?.focus();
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
        <Button
          type="submit"
          disabled={!isReady}
          aria-disabled={state === "sending" || undefined}
          className={styles.send}
        >
          {state === "sending" ? "Sending…" : "Send message"}
        </Button>
        <noscript>
          <p className={styles.note}>This form needs JavaScript. Without it, please use one of the links above.</p>
        </noscript>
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

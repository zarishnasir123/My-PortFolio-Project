"use client";

import {
  createContext,
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/Button";
import { answerOf } from "@/lib/admin/answer";
import { IDLE, type FormAction, type FormState } from "@/lib/admin/form";

import styles from "./AdminForm.module.css";

/** What Django did not accept, by the name of the field. Every Field looks here for its own text. */
export const FieldErrors = createContext<Record<string, string>>({});

/**
 * The forms with something in them that nobody has saved yet. Next.js keeps a page that was
 * left, hidden, and its forms count as well when somebody closes the tab or logs out.
 */
const unsaved = new Set<HTMLFormElement>();

function warn(event: BeforeUnloadEvent) {
  // A page that Next.js has thrown away took its forms along.
  if ([...unsaved].some((form) => form.isConnected)) event.preventDefault();
}

function markUnsaved(form: HTMLFormElement) {
  unsaved.add(form);
  // The browser adds the same function only once.
  window.addEventListener("beforeunload", warn);
}

function markSaved(form: HTMLFormElement | null) {
  if (form) unsaved.delete(form);
  if (unsaved.size === 0) window.removeEventListener("beforeunload", warn);
}

export interface AdminFormProps {
  action: FormAction;
  children: ReactNode;
  /** The words on the main button. */
  submit?: string;
  /** What it says while the form is on its way. */
  pending?: string;
  /** More buttons. Each one has name="intent" and says with its value what else should happen. */
  buttons?: ReactNode;
  /** Empties the form after it was saved, for a form that adds something. */
  startsOver?: boolean;
  /**
   * Another page comes after saving: always, or when the field with this name has a new value.
   * What is typed until then would be lost, so the fields wait.
   */
  leadsOn?: true | string;
  /** Nothing of a login can be saved, so it can be left without a question. */
  asksBeforeLeaving?: boolean;
}

export default function AdminForm({
  action,
  children,
  submit = "Save",
  pending = "Saving…",
  buttons,
  startsOver,
  leadsOn,
  asksBeforeLeaving = true,
}: AdminFormProps) {
  const form = useRef<HTMLFormElement>(null);
  /** The form that was sent. The one above is gone while the page is hidden. */
  const sent = useRef<HTMLFormElement>(null);
  /** Something was typed after the form was sent, so the answer does not count for it. */
  const isNewer = useRef(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [state, send, isPending] = useActionState(async (previous: FormState, data: FormData) => {
    try {
      const answer = await answerOf(action(previous, data));
      if (answer.status === "saved" && !isNewer.current) markSaved(sent.current);
      return answer;
    } catch (error) {
      // It is saved, and another page comes. answerOf() lets nothing else through.
      markSaved(sent.current);
      throw error;
    }
  }, IDLE);
  const answered = useRef(state);

  useEffect(() => {
    // On the way back to a page its effects run again. An answer counts only once, or it
    // would empty a form that somebody has started to fill in anew.
    if (answered.current === state) return;
    answered.current = state;
    if (state.status === "failed") {
      form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
    }
    if (state.status === "saved" && startsOver && !isNewer.current) form.current?.reset();
  }, [state, startsOver]);

  const submitForm = (event: FormEvent<HTMLFormElement>) => {
    // React would empty the form after its own way of sending it, also when Django refuses it.
    event.preventDefault();
    if (isPending) return;
    const { submitter } = event.nativeEvent as SubmitEvent;
    const data = new FormData(event.currentTarget, submitter);
    const address = typeof leadsOn === "string" && event.currentTarget.elements.namedItem(leadsOn);
    setIsLeaving(
      leadsOn === true || (address instanceof HTMLInputElement && address.value !== address.defaultValue),
    );
    sent.current = event.currentTarget;
    isNewer.current = false;
    startTransition(() => send(data));
  };

  return (
    <form
      ref={form}
      className={styles.form}
      action={send}
      onSubmit={submitForm}
      onInput={(event) => {
        if (asksBeforeLeaving) markUnsaved(event.currentTarget);
        isNewer.current = true;
      }}
      noValidate
    >
      <div className={styles.fields} inert={isLeaving && isPending}>
        <FieldErrors value={state.fields}>{children}</FieldErrors>
      </div>
      <div className={styles.end}>
        <Button type="submit" icon={null} aria-disabled={isPending || undefined} className={styles.submit}>
          {isPending ? pending : submit}
        </Button>
        {buttons}
        <p role="status" className={styles.message} data-status={state.status}>
          {!isPending && state.message}
        </p>
      </div>
    </form>
  );
}

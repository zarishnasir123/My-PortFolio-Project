"use client";

import {
  createContext,
  startTransition,
  useActionState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/Button";
import { IDLE, type FormAction } from "@/lib/admin/form";

import styles from "./AdminForm.module.css";

/** What Django did not accept, by the name of the field. Every Field looks here for its own text. */
export const FieldErrors = createContext<Record<string, string>>({});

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
}

export default function AdminForm({
  action,
  children,
  submit = "Save",
  pending = "Saving…",
  buttons,
  startsOver,
}: AdminFormProps) {
  const [state, send, isPending] = useActionState(action, IDLE);
  const form = useRef<HTMLFormElement>(null);
  const isChanged = useRef(false);

  useEffect(() => {
    if (state.status === "failed") {
      form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
    }
    if (state.status === "saved") {
      isChanged.current = false;
      if (startsOver) form.current?.reset();
    }
  }, [state, startsOver]);

  // Closing the tab with a text that is not saved yet needs a second thought.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (isChanged.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const submitForm = (event: FormEvent<HTMLFormElement>) => {
    // React would empty the form after its own way of sending it, also when Django refuses it.
    event.preventDefault();
    if (isPending) return;
    const { submitter } = event.nativeEvent as SubmitEvent;
    const data = new FormData(event.currentTarget, submitter);
    startTransition(() => send(data));
  };

  return (
    <form
      ref={form}
      className={styles.form}
      action={send}
      onSubmit={submitForm}
      onInput={() => {
        isChanged.current = true;
      }}
      noValidate
    >
      <FieldErrors value={state.fields}>{children}</FieldErrors>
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

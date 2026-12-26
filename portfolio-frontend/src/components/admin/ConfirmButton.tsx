"use client";

import { useId, useRef, useState, useTransition } from "react";

import { useCloseOnLeave } from "@/hooks/useCloseOnLeave";
import { answerOf } from "@/lib/admin/answer";
import type { FormState } from "@/lib/admin/form";

import styles from "./ConfirmButton.module.css";

export interface ConfirmButtonProps {
  /** On the button, for example "Delete". The question repeats it. */
  label: string;
  question: string;
  /** What is gone afterwards. */
  text: string;
  action: () => Promise<FormState>;
}

/** For everything that cannot be undone: it asks first. */
export default function ConfirmButton({ label, question, text, action }: ConfirmButtonProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  useCloseOnLeave(dialog);

  const ask = () => {
    dialog.current?.showModal();
    // The browser would start on the first button, and that one deletes. autoFocus is no help:
    // React writes it only into pages that come from the server.
    cancel.current?.focus();
  };
  const run = () => {
    if (isPending) return;
    startTransition(async () => {
      const result = await answerOf(action());
      if (result.status === "failed") setFailure(result.message);
      else dialog.current?.close();
    });
  };

  return (
    <>
      <button type="button" className={styles.danger} onClick={ask}>
        {label}
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={id}
        onClose={() => setFailure(null)}
        // A deletion that is on its way cannot be called back, so the question stays as well.
        onCancel={(event) => {
          if (isPending) event.preventDefault();
        }}
      >
        <h2 id={id}>{question}</h2>
        <p>{text}</p>
        {failure && (
          <p role="alert" className={styles.failure}>
            {failure}
          </p>
        )}
        <div className={styles.answers}>
          <button type="button" className={styles.yes} onClick={run} aria-disabled={isPending || undefined}>
            {isPending ? "One moment…" : label}
          </button>
          <button
            ref={cancel}
            type="button"
            className={styles.no}
            onClick={() => {
              if (!isPending) dialog.current?.close();
            }}
            aria-disabled={isPending || undefined}
          >
            Cancel
          </button>
        </div>
      </dialog>
    </>
  );
}

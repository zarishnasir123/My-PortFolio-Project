"use client";

import { useId, useRef, useState, useTransition } from "react";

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
  const [failure, setFailure] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = () =>
    startTransition(async () => {
      const result = await action();
      if (result.status === "failed") setFailure(result.message);
      else dialog.current?.close();
    });

  return (
    <>
      <button type="button" className={styles.danger} onClick={() => dialog.current?.showModal()}>
        {label}
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby={id} onClose={() => setFailure(null)}>
        <h2 id={id}>{question}</h2>
        <p>{text}</p>
        {failure && (
          <p role="alert" className={styles.failure}>
            {failure}
          </p>
        )}
        <div className={styles.answers}>
          <button type="button" className={styles.yes} onClick={run} disabled={isPending}>
            {isPending ? "One moment…" : label}
          </button>
          <button type="button" className={styles.no} onClick={() => dialog.current?.close()} autoFocus>
            Cancel
          </button>
        </div>
      </dialog>
    </>
  );
}

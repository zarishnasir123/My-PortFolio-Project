"use client";

import { useState, useTransition } from "react";

import { answerOf } from "@/lib/admin/answer";
import type { FormState } from "@/lib/admin/form";

import styles from "./ActionButton.module.css";

export interface ActionButtonProps {
  label: string;
  /** While it runs. */
  pending: string;
  action: () => Promise<FormState>;
  /** There is nothing left to do. The button goes, and the answer to its last click stays. */
  isDone?: boolean;
}

/** A button that does one thing in Django and says how it went. */
export default function ActionButton({ label, pending, action, isDone }: ActionButtonProps) {
  const [result, setResult] = useState<FormState | null>(null);
  const [isPending, startTransition] = useTransition();
  if (isDone && !result) return null;

  return (
    <div className={styles.action}>
      {!isDone && (
        <button
          type="button"
          className={styles.button}
          aria-disabled={isPending || undefined}
          onClick={() => {
            if (!isPending) startTransition(async () => setResult(await answerOf(action())));
          }}
        >
          {isPending ? pending : label}
        </button>
      )}
      <p role="status" data-status={result?.status}>
        {!isPending && result?.message}
      </p>
    </div>
  );
}

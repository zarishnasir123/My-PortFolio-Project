"use client";

import { useState, useTransition } from "react";

import type { FormState } from "@/lib/admin/form";

import styles from "./ActionButton.module.css";

export interface ActionButtonProps {
  label: string;
  /** While it runs. */
  pending: string;
  action: () => Promise<FormState>;
}

/** A button that does one thing in Django and says how it went. */
export default function ActionButton({ label, pending, action }: ActionButtonProps) {
  const [result, setResult] = useState<FormState | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <div className={styles.action}>
      <button
        type="button"
        className={styles.button}
        aria-disabled={isPending || undefined}
        onClick={() => {
          if (!isPending) startTransition(async () => setResult(await action()));
        }}
      >
        {isPending ? pending : label}
      </button>
      <p role="status" data-status={result?.status}>
        {!isPending && result?.message}
      </p>
    </div>
  );
}

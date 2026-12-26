"use client";

import { useContext, useId, type ComponentProps, type ReactNode } from "react";

import { FieldErrors } from "./AdminForm";
import styles from "./Field.module.css";

interface Shared {
  /** The name that the field has in the API. */
  name: string;
  label: string;
  hint?: ReactNode;
}

/** Connects a field with its label, its hint and what Django says about it. */
function useField(name: string, hint: ReactNode) {
  const id = useId();
  const error = useContext(FieldErrors)[name];
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");

  return {
    error,
    id,
    attributes: {
      id,
      name,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": described || undefined,
    },
  };
}

function Frame({ id, label, hint, error, children }: Omit<Shared, "name"> & { id: string; error?: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({ name, label, hint, ...input }: ComponentProps<"input"> & Shared) {
  const { id, error, attributes } = useField(name, hint);
  return (
    <Frame id={id} label={label} hint={hint} error={error}>
      <input type="text" {...input} {...attributes} />
    </Frame>
  );
}

/** Grows with its text. */
export function TextArea({ name, label, hint, ...input }: ComponentProps<"textarea"> & Shared) {
  const { id, error, attributes } = useField(name, hint);
  return (
    <Frame id={id} label={label} hint={hint} error={error}>
      <textarea rows={4} {...input} {...attributes} />
    </Frame>
  );
}

export function SelectField({ name, label, hint, children, ...input }: ComponentProps<"select"> & Shared) {
  const { id, error, attributes } = useField(name, hint);
  return (
    <Frame id={id} label={label} hint={hint} error={error}>
      <select {...input} {...attributes}>
        {children}
      </select>
    </Frame>
  );
}

export function CheckField({ name, label, hint, ...input }: ComponentProps<"input"> & Shared) {
  const { id, error, attributes } = useField(name, hint);
  return (
    <div className={styles.field}>
      <label className={styles.check}>
        <input type="checkbox" {...input} {...attributes} />
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}

/** What Django says about fields that are not drawn here. */
export function FieldError({ name }: Pick<Shared, "name">) {
  const error = useContext(FieldErrors)[name];
  return error && <p className={styles.error}>{error}</p>;
}

/** Two or more short fields next to each other, where there is room for it. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}

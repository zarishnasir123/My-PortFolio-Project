"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";

import { TextField } from "./Field";
import styles from "./PictureField.module.css";

/** The same limit as IMAGE_MAX_BYTES in the settings of Django, which checks it again. */
const MAX_MEGABYTES = 2;

/** Shows the chosen picture, and says before the upload when it is too large. */
export default function PictureField({ name, label }: { name: string; label: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // The browser gives the memory of the old picture back as soon as a new one is shown.
  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);

  // After an upload the form is empty again, and so is this.
  useEffect(() => {
    const form = field.current?.form;
    const forget = () => setPreview(null);
    form?.addEventListener("reset", forget);
    return () => form?.removeEventListener("reset", forget);
  }, []);

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];

    const isTooLarge = file !== undefined && file.size > MAX_MEGABYTES * 1024 * 1024;
    setProblem(
      isTooLarge
        ? `This picture has ${(file.size / 1024 / 1024).toFixed(1)} MB, and Django takes ${MAX_MEGABYTES} MB. Save it as a JPEG or make it smaller first.`
        : null,
    );
    if (isTooLarge) input.value = "";
    setPreview(file && !isTooLarge ? URL.createObjectURL(file) : null);
  };

  return (
    <div className={styles.picture}>
      <TextField
        ref={field}
        name={name}
        label={label}
        hint={`JPEG, PNG or WebP, at most ${MAX_MEGABYTES} MB.`}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={choose}
        required
      />
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- a file on this computer needs no optimizing */}
      {preview && <img src={preview} alt="The chosen picture" className={styles.preview} />}
    </div>
  );
}

import type { ReactNode } from "react";

import Reveal from "./Reveal";
import RevealLine from "./RevealLine";
import styles from "./SectionHeading.module.css";

export interface SectionHeadingProps {
  /** For aria-labelledby of the section. */
  id: string;
  label: string;
  /** Where the content of the section comes from, for example "GET /api/v1/skills/". */
  endpoint?: string;
  /** The heading: a quiet line and a strong one, like the greeting at the top. */
  quiet: string;
  strong: string;
  /** A sentence or two below it. */
  children?: ReactNode;
}

export default function SectionHeading({ id, label, endpoint, quiet, strong, children }: SectionHeadingProps) {
  const [method, path] = endpoint?.split(" ") ?? [];

  return (
    <div className={styles.heading}>
      <p className={styles.label}>
        {label}
        {endpoint && (
          <code>
            <span className={styles.method}>{method}</span> {path}
          </code>
        )}
      </p>
      <Reveal as="h2" id={id} kind="lines" className={styles.title}>
        <RevealLine>{quiet}</RevealLine>{" "}
        <RevealLine>
          <strong>{strong}</strong>
        </RevealLine>
      </Reveal>
      {children && (
        <Reveal as="p" className={styles.text}>
          {children}
        </Reveal>
      )}
    </div>
  );
}

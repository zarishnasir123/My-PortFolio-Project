import type { ReactNode } from "react";

import styles from "./Panel.module.css";

export interface PanelProps {
  title?: string;
  text?: string;
  children?: ReactNode;
}

/** One part of a page of the dashboard. */
export default function Panel({ title, text, children }: PanelProps) {
  return (
    <section className={styles.panel}>
      {title && (
        <header>
          <h2>{title}</h2>
          {text && <p>{text}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

/** Something that opens to be edited. Closed, it is one line of a list. */
export function Fold({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className={styles.fold}>
      <summary>{summary}</summary>
      <div className={styles.inside}>{children}</div>
    </details>
  );
}

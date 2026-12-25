import type { ReactNode } from "react";

import styles from "./Notice.module.css";

export interface NoticeProps {
  /** The answer in the words of HTTP, for example "404 Not Found". */
  status: string;
  /** The heading: a quiet line and a strong one, like everywhere on the site. */
  quiet: string;
  strong: string;
  text: string;
  /** What to do now. */
  children: ReactNode;
}

/** A page that has nothing to show, and says so. */
export default function Notice({ status, quiet, strong, text, children }: NoticeProps) {
  return (
    <section className={styles.notice}>
      <p className={styles.status}>
        <code>{status}</code>
      </p>
      <h1>
        {quiet} <strong>{strong}</strong>
      </h1>
      <p className={styles.text}>{text}</p>
      <div className={styles.actions}>{children}</div>
    </section>
  );
}

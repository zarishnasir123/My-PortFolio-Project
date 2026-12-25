import type { ReactNode } from "react";

import styles from "./Reveal.module.css";

/** One line of a heading inside <Reveal kind="lines">. */
export default function RevealLine({ children }: { children: ReactNode }) {
  return (
    <span className={styles.line}>
      <span>{children}</span>
    </span>
  );
}

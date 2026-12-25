import { Fragment, type CSSProperties } from "react";

import styles from "./ScrollText.module.css";

export interface ScrollTextProps {
  /** Paragraphs, with an empty line between them. */
  children: string;
  className?: string;
}

/**
 * A text whose words light up one after the other while it scrolls through the window.
 *
 * The browser does it all in CSS. Where it does not know scroll animations, or where the
 * visitor wants no motion, the text simply stands there.
 */
export default function ScrollText({ children, className }: ScrollTextProps) {
  const paragraphs = children
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim().split(/\s+/))
    .filter(([first]) => first);
  const count = paragraphs.reduce((sum, words) => sum + words.length, 0);
  let index = 0;

  return (
    <div
      className={className ? `${styles.text} ${className}` : styles.text}
      style={{ "--count": count } as CSSProperties}
    >
      {paragraphs.map((words, paragraph) => (
        <p key={paragraph}>
          {words.map((word, position) => (
            <Fragment key={position}>
              <span style={{ "--index": index++ } as CSSProperties}>{word}</span>{" "}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}

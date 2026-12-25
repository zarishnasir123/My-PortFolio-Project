"use client";

import { useMemo, type CSSProperties } from "react";

import { useActiveSection } from "@/hooks/useActiveSection";

import styles from "./ChapterNav.module.css";

export interface ChapterNavProps {
  chapters: { id: string; title: string }[];
}

/** The contents next to the text, with a line that has come as far as the reader. */
export default function ChapterNav({ chapters }: ChapterNavProps) {
  const ids = useMemo(() => chapters.map(({ id }) => id), [chapters]);
  const active = useActiveSection(ids, true);
  const done = active === null ? 0 : ids.indexOf(active) + 1;

  return (
    <nav className={styles.contents} aria-label="On this page">
      <ol style={{ "--done": done } as CSSProperties}>
        {chapters.map(({ id, title }) => (
          <li key={id}>
            <a href={`#${id}`} aria-current={id === active ? "location" : undefined}>
              {title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

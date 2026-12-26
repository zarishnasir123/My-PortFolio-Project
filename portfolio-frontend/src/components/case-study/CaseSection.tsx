import type { ReactNode } from "react";

import Reveal from "@/components/ui/Reveal";

import styles from "./CaseSection.module.css";

export interface CaseSectionProps {
  id: string;
  title: string;
  className?: string;
  children: ReactNode;
}

/** A part of a case study: its heading, and what belongs to it. */
export default function CaseSection({ id, title, className, children }: CaseSectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={className}>
      <Reveal as="h2" id={`${id}-title`} className={styles.title}>
        {title}
      </Reveal>
      <Reveal className={styles.content}>{children}</Reveal>
    </section>
  );
}

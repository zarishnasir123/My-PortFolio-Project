import Link from "next/link";
import { ViewTransition } from "react";

import { ArrowRight } from "@/components/ui/icons";
import type { ProjectCard } from "@/types/api";

import styles from "./NextProject.module.css";

/** The end of a case study leads to the next one. After the last one comes the first. */
export default function NextProject({ project }: { project: ProjectCard }) {
  const { slug, title, short_description } = project;

  return (
    <nav className={styles.next} aria-label="Next project">
      <Link href={`/projects/${slug}`} prefetch>
        <span className={styles.label}>Next project</span>
        <ViewTransition name={`title-${slug}`} share="title" default="none">
          <span className={styles.title}>{title}</span>
        </ViewTransition>
        <span className={styles.description}>{short_description}</span>
        <ArrowRight />
      </Link>
    </nav>
  );
}

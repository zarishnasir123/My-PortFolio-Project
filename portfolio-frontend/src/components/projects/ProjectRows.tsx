import Link from "next/link";
import { ViewTransition } from "react";

import { ArrowRight } from "@/components/ui/icons";
import Reveal from "@/components/ui/Reveal";
import { nameList } from "@/lib/format";
import type { ProjectCard } from "@/types/api";

import styles from "./ProjectRows.module.css";

/** The projects that do not get a sheet of their own, one per line. */
export default function ProjectRows({ projects }: { projects: ProjectCard[] }) {
  return (
    <Reveal as="ul" className={styles.rows}>
      {projects.map(({ slug, title, short_description, technologies }) => (
        <li key={slug}>
          <Link href={`/projects/${slug}`} prefetch className={styles.row}>
            <ViewTransition name={`title-${slug}`} share="title" default="none">
              <h3>{title}</h3>
            </ViewTransition>
            <p>{short_description}</p>
            <p className={styles.technologies}>{nameList(technologies, 4)}</p>
            <ArrowRight />
          </Link>
        </li>
      ))}
    </Reveal>
  );
}

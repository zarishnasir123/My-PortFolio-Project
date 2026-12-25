import Link from "next/link";
import { ViewTransition } from "react";

import { TextLink } from "@/components/ui/Button";
import { ArrowLeft, ArrowOut } from "@/components/ui/icons";
import type { ProjectDetail } from "@/types/api";

import styles from "./CaseHeader.module.css";

/** The top of a case study: the name, one sentence, and the way to the code. */
export default function CaseHeader({ project }: { project: ProjectDetail }) {
  const { slug, title, short_description, technologies } = project;
  const links = [
    { label: "Code", href: project.github_url },
    { label: "Live app", href: project.live_url },
    { label: "API documentation", href: project.api_docs_url },
  ].filter(({ href }) => href);

  return (
    <header className={styles.header}>
      <p className={styles.path}>
        <Link href="/#projects">
          <ArrowLeft />
          All projects
        </Link>
        <code>
          <span className={styles.method}>GET</span> /api/v1/projects/{slug}/
        </code>
      </p>

      <h1>
        {/* On the way here from the landing page, the browser moves the name to this place. */}
        <ViewTransition name={`title-${slug}`} share="title" default="none">
          <span className={styles.title}>{title}</span>
        </ViewTransition>
      </h1>

      <div className={styles.summary}>
        <p className={styles.description}>{short_description}</p>
        <div className={styles.facts}>
          {technologies.length > 0 && (
            <div>
              <h2>Built with</h2>
              <ul className={styles.technologies}>
                {technologies.map(({ id, name }) => (
                  <li key={id}>{name}</li>
                ))}
              </ul>
            </div>
          )}
          {links.length > 0 && (
            <div>
              <h2>Links</h2>
              <ul className={styles.links}>
                {links.map(({ label, href }) => (
                  <li key={label}>
                    <TextLink href={href} icon={<ArrowOut />}>
                      {label}
                    </TextLink>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

import Link from "next/link";
import { ViewTransition } from "react";

import { ButtonLink, TextLink } from "@/components/ui/Button";
import { ArrowLeft, ArrowOut } from "@/components/ui/icons";
import ScreenFrame from "@/components/ui/ScreenFrame";
import { shortUrl } from "@/lib/format";
import type { ProjectDetail } from "@/types/api";

import styles from "./CaseHeader.module.css";

/** From this many letters on, a name is written smaller. */
const LONG_NAME = 16;

/** The top of a case study: what the project is, how it looks, and the way to it. */
export default function CaseHeader({ project }: { project: ProjectDetail }) {
  const { slug, title, short_description, technologies, cover_image, live_url } = project;
  // The first one that there is becomes the button.
  const [main, ...others] = [
    { label: "Open the live app", href: live_url },
    { label: "View the code", href: project.github_url },
    { label: "API documentation", href: project.api_docs_url },
  ].filter(({ href }) => href);

  return (
    <header className={styles.header}>
      <div className={styles.text}>
        <Link href="/#projects" className={styles.back}>
          <ArrowLeft />
          All projects
        </Link>
        <h1 data-long={title.length >= LONG_NAME || undefined}>
          {/* On the way here from the landing page, the browser moves the name to this place. */}
          <ViewTransition name={`title-${slug}`} share="title" default="none">
            <span className={styles.title}>{title}</span>
          </ViewTransition>
        </h1>
        <p className={styles.description}>{short_description}</p>
        {main && (
          <div className={styles.links}>
            <ButtonLink href={main.href} icon={<ArrowOut />}>
              {main.label}
            </ButtonLink>
            {others.map(({ label, href }) => (
              <TextLink key={label} href={href} icon={<ArrowOut />}>
                {label}
              </TextLink>
            ))}
          </div>
        )}
        {technologies.length > 0 && (
          <div className={styles.technologies}>
            <h2>Built with</h2>
            <ul>
              {technologies.map(({ id, name }) => (
                <li key={id}>{name}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {cover_image && (
        <ScreenFrame
          image={cover_image}
          address={shortUrl(live_url) || title}
          sizes="(min-width: 60rem) 54vw, 100vw"
          preload
          className={styles.screen}
        />
      )}
    </header>
  );
}

import Link from "next/link";
import { ViewTransition } from "react";

import { ButtonLink, TextLink } from "@/components/ui/Button";
import { ArrowOut } from "@/components/ui/icons";
import { InlineText } from "@/components/ui/RichText";
import ScreenFrame from "@/components/ui/ScreenFrame";
import { shortUrl } from "@/lib/format";
import type { TitledText } from "@/lib/rich-text";
import type { ProjectCard } from "@/types/api";

import styles from "./ProjectSheet.module.css";

/** A project with the first of its challenges, which the list of projects does not have. */
export interface ProjectWithChallenge extends ProjectCard {
  challenge: TitledText | null;
}

/** One project on the landing page. */
export default function ProjectSheet({ project }: { project: ProjectWithChallenge }) {
  const { slug, title, short_description, cover_image, technologies, github_url, live_url, challenge } = project;
  const href = `/projects/${slug}`;

  return (
    <article className={styles.project} aria-labelledby={`${slug}-title`}>
      <div className={styles.text}>
        <h3 id={`${slug}-title`}>
          <ViewTransition name={`title-${slug}`} share="title" default="none">
            <Link href={href} prefetch>
              {title}
            </Link>
          </ViewTransition>
        </h3>
        <p className={styles.description}>{short_description}</p>
        {technologies.length > 0 && (
          <ul className={styles.technologies} aria-label="Technologies">
            {technologies.map(({ id, name }) => (
              <li key={id}>{name}</li>
            ))}
          </ul>
        )}
        {challenge && (
          <div className={styles.challenge}>
            <h4>The hard part</h4>
            <p>
              {challenge.title && (
                <strong>
                  {challenge.title}
                  {/[?!]$/.test(challenge.title) ? " " : ". "}
                </strong>
              )}
              <InlineText parts={challenge.text} />
            </p>
          </div>
        )}
        <div className={styles.links}>
          <ButtonLink href={href}>
            <span>
              <span className={styles.verb}>Read the </span>
              <span className={styles.what}>case study</span>
              <span className="visually-hidden"> of {title}</span>
            </span>
          </ButtonLink>
          {github_url && (
            <TextLink href={github_url} icon={<ArrowOut />}>
              Code
            </TextLink>
          )}
          {live_url && (
            <TextLink href={live_url} icon={<ArrowOut />}>
              Live app
            </TextLink>
          )}
        </div>
      </div>

      {cover_image && (
        <ScreenFrame
          image={cover_image}
          address={shortUrl(live_url) || title}
          sizes="(min-width: 60rem) 50vw, 100vw"
          className={styles.cover}
        />
      )}
    </article>
  );
}

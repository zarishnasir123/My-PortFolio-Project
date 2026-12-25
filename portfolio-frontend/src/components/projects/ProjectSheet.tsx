import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";

import { ButtonLink, TextLink } from "@/components/ui/Button";
import { ArrowOut } from "@/components/ui/icons";
import { SYSTEMS } from "@/content/systems";
import type { ProjectCard } from "@/types/api";

import styles from "./ProjectSheet.module.css";
import RequestLine from "./RequestLine";

/** One project on the landing page. */
export default function ProjectSheet({ project }: { project: ProjectCard }) {
  const { slug, title, short_description, cover_image, technologies, github_url, live_url } = project;
  const system = SYSTEMS[slug];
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

      {system ? (
        <RequestLine system={system} slug={slug} project={title} />
      ) : (
        cover_image && (
          <figure className={styles.cover}>
            <Image
              src={cover_image.url}
              alt={cover_image.alt_text}
              fill
              sizes="(min-width: 60rem) 50vw, 100vw"
            />
          </figure>
        )
      )}
    </article>
  );
}

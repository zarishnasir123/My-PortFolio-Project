import RequestLine from "@/components/projects/RequestLine";
import Reveal from "@/components/ui/Reveal";
import RevealLine from "@/components/ui/RevealLine";
import type { System } from "@/content/systems";

import styles from "./CaseRequest.module.css";

export interface CaseRequestProps {
  system: System;
  slug: string;
  project: string;
}

/** The way of one request through the project, with all of its steps written out. */
export default function CaseRequest({ system, slug, project }: CaseRequestProps) {
  return (
    <section className={styles.request} aria-labelledby="request-title">
      <Reveal as="h2" id="request-title" kind="lines" className={styles.title}>
        <RevealLine>What happens after</RevealLine>{" "}
        <RevealLine>
          <strong>“{system.button}”</strong>
        </RevealLine>
      </Reveal>
      <Reveal kind="none">
        <RequestLine system={system} slug={slug} project={project} withList />
      </Reveal>
    </section>
  );
}

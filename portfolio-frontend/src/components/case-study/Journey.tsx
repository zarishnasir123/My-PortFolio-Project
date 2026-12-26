import Reveal from "@/components/ui/Reveal";
import RevealLine from "@/components/ui/RevealLine";
import type { System } from "@/content/systems";

import styles from "./Journey.module.css";
import SystemFlow from "./SystemFlow";

/** The way of one request through the project, from its first step to the last. */
export default function Journey({ system }: { system: System }) {
  return (
    <section className={styles.journey} aria-labelledby="journey-title">
      <Reveal as="h2" id="journey-title" kind="lines" className={styles.title}>
        <RevealLine>The journey of</RevealLine>{" "}
        <RevealLine>
          <strong>{system.traveller}</strong>
        </RevealLine>
      </Reveal>
      <SystemFlow system={system} />
    </section>
  );
}

import type { ReactNode } from "react";

import { Beat, BeatStep, Scene } from "@/components/story/Beat";
import SectionHeading from "@/components/ui/SectionHeading";
import { JOURNEY } from "@/content/journey";
import { yearRange } from "@/lib/format";
import type { Education } from "@/types/api";

import styles from "./Journey.module.css";

/** The degree, and what was learned next to it. In the story every step is a book on the pile. */
export default function Journey({ education }: { education: Education[] }) {
  return (
    <Beat
      id="journey"
      labelledBy="journey-title"
      steps={education.length + JOURNEY.length}
      pace={0.45}
      className={styles.journey}
    >
      <Scene side="left" className={styles.scene}>
        <SectionHeading
          id="journey-title"
          label="Journey"
          endpoint="GET /api/v1/education/"
          quiet="Learning by building,"
          strong="one project after another."
        />
        <div className={styles.steps}>
          {education.map((degree) => (
            <Step
              key={degree.id}
              when={yearRange(degree.start_year, degree.end_year)}
              title={`${degree.degree} ${degree.field_of_study}`}
            >
              <p>{degree.institution}</p>
              {degree.description && <p>{degree.description}</p>}
            </Step>
          ))}
          {JOURNEY.map(({ title, text }, index) => (
            <Step key={title} when={index === JOURNEY.length - 1 ? "Now" : undefined} title={title}>
              <p>{text}</p>
            </Step>
          ))}
        </div>
      </Scene>
    </Beat>
  );
}

function Step({ when, title, children }: { when?: string; title: string; children: ReactNode }) {
  return (
    <BeatStep subject={title} className={styles.step}>
      <h3>
        {title}
        {when && <span className={styles.when}>{when}</span>}
      </h3>
      <div className={styles.text}>{children}</div>
    </BeatStep>
  );
}

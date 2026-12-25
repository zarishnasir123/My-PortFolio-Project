import type { CSSProperties, ReactNode } from "react";

import type { BeatId } from "@/lib/story/script";

import styles from "./Beat.module.css";

export interface BeatProps {
  id: BeatId;
  /** The id of its heading. */
  labelledBy: string;
  /** How many steps it has, and how much of a window the visitor scrolls for each of them. */
  steps: number;
  pace: number;
  className?: string;
  children: ReactNode;
}

/**
 * A section of the landing page.
 *
 * While the story plays it is taller than the window, and its scene stays in the window for
 * as long as the visitor scrolls through its steps. Without the story it is a section like
 * any other: the stylesheets have separate rules for the two, under :root[data-story].
 */
export function Beat({ id, labelledBy, steps, pace, className, children }: BeatProps) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      data-beat={id}
      className={join(styles.beat, className)}
      style={{ "--steps": steps, "--pace": `${pace * 100}svh` } as CSSProperties}
    >
      {children}
    </section>
  );
}

/** The side of the window that the text is on. The picture gets the other one. */
export type Side = "left" | "right" | "both";

export interface SceneProps {
  /** For a scene whose heading stays while its steps change. */
  side?: Side;
  className?: string;
  children: ReactNode;
}

export function Scene({ side, className, children }: SceneProps) {
  return (
    <div data-scene data-side={side} className={join(styles.scene, className)}>
      {children}
    </div>
  );
}

export interface BeatStepProps {
  /** What the step is about, for the picture: see lib/story/script.ts. */
  subject?: string;
  details?: string[];
  side?: Side;
  className?: string;
  children: ReactNode;
}

/** One stop of the story. All steps of a scene lie at the same place, and one is there. */
export function BeatStep({ subject = "", details, side, className, children }: BeatStepProps) {
  return (
    <div
      data-step={subject}
      data-details={details?.join("|")}
      data-side={side}
      className={join(styles.step, className)}
    >
      {children}
    </div>
  );
}

function join(own: string, extra?: string): string {
  return extra ? `${own} ${extra}` : own;
}

"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";

import { Button } from "@/components/ui/Button";
import { Pause, Play, Replay } from "@/components/ui/icons";
import type { System } from "@/content/systems";
import { drawRequestLine } from "@/lib/request-line";
import { runningRequest } from "@/lib/story/signals";

import styles from "./RequestLine.module.css";

/** Long enough to read what a step says. */
const STEP_MS = 2800;
/** The width that the server draws for. The browser knows the real one. */
const DEFAULT_WIDTH = 480;
const CORNER = 12;

export interface RequestLineProps {
  system: System;
  slug: string;
  /** The name of the project, for screen readers. */
  project: string;
  /** Whether all steps are listed next to the drawing, or only the current one below it. */
  withList?: boolean;
}

/**
 * The button of a project, and what happens after somebody presses it: a line that
 * travels through the parts of the system, with a sentence for every stop.
 *
 * The slider over the drawing goes to any step by hand, with a finger, the mouse or the
 * arrow keys. The steps are also a normal list in the page, for search engines and for
 * screen readers.
 */
export default function RequestLine({ system, slug, project, withList = false }: RequestLineProps) {
  const { button, lanes, steps } = system;
  const last = steps.length - 1;

  // Null until somebody presses the button for the first time.
  const [step, setStep] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const current = step === null ? undefined : steps[step];

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => {
      const next = (step ?? -1) + 1;
      setStep(next);
      if (next >= last) setRunning(false);
    }, STEP_MS);
    return () => window.clearTimeout(timer);
  }, [running, step, last]);

  // The desk of the story plays along: what is on it, and the screen of the laptop.
  useEffect(() => {
    if (step === null) return;
    runningRequest.set({ project: slug, step });
    return () => runningRequest.set(null);
  }, [slug, step]);

  const press = () => {
    if (running) {
      setRunning(false);
      return;
    }
    // At the end it starts over, after a pause it goes on.
    if (step === null || step === last) setStep(0);
    setRunning(true);
  };

  const board = useRef<HTMLDivElement>(null);
  const size = useSize(board);
  const line = useMemo(
    () => drawRequestLine(steps.map(({ lane }) => lane), lanes.length, { ...size, radius: CORNER }),
    [steps, lanes, size],
  );

  const progress = step === null ? 0 : line.stops[step];

  return (
    <div className={withList ? `${styles.request} ${styles.withList}` : styles.request}>
      <div className={styles.start}>
        <Button
          onClick={press}
          icon={running ? <Pause /> : step === last ? <Replay /> : <Play />}
          data-idle={step === null || undefined}
          className={styles.button}
        >
          {button}
          <span className="visually-hidden">
            {running ? ", pause" : `, follow this request through ${project}`}
          </span>
        </Button>
        <p className={styles.invitation} aria-hidden>
          {step === null ? "Press it and follow the request." : `Step ${step + 1} of ${steps.length}`}
        </p>
      </div>

      <div className={styles.drawing}>
        <ul className={styles.lanes} aria-hidden>
          {lanes.map((lane, index) => (
            <li key={lane} data-active={current?.lane === index || undefined}>
              {lane}
            </li>
          ))}
        </ul>
        <div ref={board} className={styles.board}>
          <svg viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none" aria-hidden>
            <path className={styles.track} d={line.path} pathLength={1} />
            <path
              className={styles.progress}
              d={line.path}
              pathLength={1}
              style={{ strokeDashoffset: 1 - progress }}
              data-hidden={step === null || undefined}
            />
            {line.points.map(({ x, y }, index) => (
              <circle
                key={index}
                className={styles.stop}
                cx={x}
                cy={y}
                r="4.5"
                data-passed={(step !== null && index <= step) || undefined}
              />
            ))}
            {step !== null && (
              <circle
                className={styles.head}
                r="8"
                style={{ offsetPath: `path("${line.path}")`, offsetDistance: `${progress * 100}%` }}
              />
            )}
          </svg>
          <input
            type="range"
            className={styles.slider}
            min={0}
            max={last}
            step={1}
            value={step ?? 0}
            onChange={(event) => {
              setRunning(false);
              setStep(Number(event.target.value));
            }}
            aria-label={`Step of the request through ${project}`}
            aria-valuetext={`${(step ?? 0) + 1}, ${lanes[steps[step ?? 0].lane]}`}
          />
        </div>
      </div>

      <ol className={styles.steps}>
        {steps.map(({ lane, text }, index) => (
          <li key={index} data-active={index === step || undefined}>
            <span className={styles.lane}>{lanes[lane]}</span> <span>{text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** How large the drawing really is. Its corners stay round only when it is known. */
function useSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: DEFAULT_WIDTH, height: 288 });

  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      // Zero while the page is hidden.
      if (contentRect.width > 0) setSize({ width: contentRect.width, height: contentRect.height });
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);

  return size;
}

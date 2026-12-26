"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";

import type { System } from "@/content/systems";
import { useActiveSection } from "@/hooks/useActiveSection";
import { drawRequestLine } from "@/lib/request-line";

import styles from "./SystemFlow.module.css";

/** The size that the server draws for. The browser knows the real one. */
const DEFAULT_SIZE = { width: 480, height: 360 };
const CORNER = 12;

/**
 * The steps of a request as a list, and beside it the parts of the system with a line that
 * travels from one to the next. It has always come as far as the reader. On a phone the
 * drawing is above the list, so there it draws itself while it passes. It says nothing that
 * is not in the list, so screen readers leave it out.
 */
export default function SystemFlow({ system: { lanes, steps } }: { system: System }) {
  const ids = useMemo(() => steps.map((_, index) => `step-${index + 1}`), [steps]);
  const active = useActiveSection(ids, true);
  const step = active === null ? -1 : ids.indexOf(active);

  const board = useRef<HTMLDivElement>(null);
  const size = useSize(board);
  const line = useMemo(
    () => drawRequestLine(steps.map(({ lane }) => lane), lanes.length, { ...size, radius: CORNER }),
    [steps, lanes, size],
  );
  const progress = step < 0 ? 0 : line.stops[step];

  return (
    <div className={styles.flow}>
      <div className={styles.drawing} aria-hidden>
        <ul className={styles.lanes}>
          {lanes.map((lane, index) => (
            <li key={lane} data-active={steps[step]?.lane === index || undefined}>
              {lane}
            </li>
          ))}
        </ul>
        <div ref={board} className={styles.board}>
          <svg
            viewBox={`0 0 ${size.width} ${size.height}`}
            preserveAspectRatio="none"
            style={{ "--progress": progress } as CSSProperties}
          >
            <path className={styles.track} d={line.path} pathLength={1} />
            <path className={styles.progress} d={line.path} pathLength={1} data-hidden={step < 0 || undefined} />
            {line.points.map(({ x, y }, index) => (
              <circle
                key={index}
                className={styles.stop}
                cx={x}
                cy={y}
                r="4.5"
                data-passed={index <= step || undefined}
              />
            ))}
            {step >= 0 && (
              <circle className={styles.head} r="8" style={{ offsetPath: `path("${line.path}")` }} />
            )}
          </svg>
        </div>
      </div>

      <ol className={styles.steps}>
        {steps.map(({ lane, text }, index) => (
          <li key={ids[index]} id={ids[index]} data-active={index === step || undefined}>
            <h3>{lanes[lane]}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** How large the drawing really is. Its corners stay round only when it is known. */
function useSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [size, setSize] = useState(DEFAULT_SIZE);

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

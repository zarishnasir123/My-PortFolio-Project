import type { CSSProperties } from "react";

import styles from "./Signature.module.css";

/**
 * The same lettering as in the loader, for the end of the page. Each stroke of the pen
 * comes with its length, so that the pen moves at an even speed.
 */
const STROKES: readonly (readonly [path: string, length: number, width: number])[] = [
  ["M48-107C59-116 68-119 78-119C95-119 108-111 126-111C136-111 143-113 149-117C120-92 100-66 75-38C62-24 50-15 36-4C48-14 58-20 70-20C84-20 92-8 108-8C130-8 147-29 155-47", 409, 17],
  ["M229-55C223-61 217-62 211-62C192-62 177-39 177-21C177-12 181-7 188-7C205-7 224-33 241-59C233-40 229-27 229-17C229-10 232-7 238-7C250-7 262-19 275-32", 280, 17],
  ["M288-60C283-45 275-25 268-7C274-28 287-58 309-61C316-62 321-59 323-52", 146, 17],
  ["M356-58C347-38 339-25 339-15C339-9 343-7 349-7C361-7 373-19 385-31", 105, 17],
  ["M409-62C399-62 394-58 397-52C402-43 425-38 425-21C425-9 410-6 398-6C388-6 381-10 376-17", 123, 17],
  ["M495-119C479-88 453-38 436-6C451-34 469-62 493-62C508-62 504-49 496-37C488-25 485-19 485-13C485-8 489-6 495-6C509-6 523-19 535-31", 333, 17],
  ["M54 36C52 43 48 51 44 59C51 47 59 35 69 35C76 35 74 40 70 46C66 51 65 54 65 56C65 59 67 59 70 59C75 59 79 55 84 49", 114, 8],
  ["M108 38C105 35 103 35 100 35C92 35 85 45 85 53C85 57 87 59 90 59C97 59 106 48 113 36C110 44 108 50 108 55C108 58 109 59 112 59C117 59 122 54 128 48", 123, 8],
  ["M148 35C143 35 141 37 143 39C145 43 155 45 155 53C155 58 148 59 143 59C139 59 136 58 133 55", 54, 8],
  ["M169 37C165 45 162 51 162 55C162 58 163 59 166 59C171 59 176 54 182 48", 46, 8],
  ["M194 36C192 42 188 51 185 59C188 50 194 37 203 35C206 35 209 36 209 39", 64, 8],
];

/** The dots of the "i", as in the loader. */
const HEART = "M0 10C-7 4-11 0-11-5C-11-9-8-11-5.5-11C-3-11-1-9.5 0-7.5C1-9.5 3-11 5.5-11C8-11 11-9 11-5C11 0 7 4 0 10Z";
const HEARTS = ["translate(369 -90) rotate(10) scale(1.5)", "translate(398 -109) rotate(24) scale(0.9)"];

const PEN_SPEED = 1100;

const MOMENTS = STROKES.map((stroke, index) => {
  const before = STROKES.slice(0, index).reduce((sum, [, length]) => sum + length, 0);
  return {
    "--start": `${(before / PEN_SPEED).toFixed(2)}s`,
    "--time": `${(stroke[1] / PEN_SPEED).toFixed(2)}s`,
  } as CSSProperties;
});

/** It writes itself when it stands in a <Reveal kind="none"> that scrolls into view. */
export default function Signature({ className }: { className?: string }) {
  return (
    <svg
      className={className ? `${styles.signature} ${className}` : styles.signature}
      viewBox="20 -134 532 206"
      aria-hidden
    >
      {STROKES.map(([path, , width], index) => (
        <path key={path} d={path} strokeWidth={width} pathLength={1} style={MOMENTS[index]} />
      ))}
      <circle className={styles.dot} cx="172" cy="21" r="4.6" />
      {HEARTS.map((place) => (
        <g key={place} transform={place}>
          <path className={styles.heart} d={HEART} />
        </g>
      ))}
    </svg>
  );
}

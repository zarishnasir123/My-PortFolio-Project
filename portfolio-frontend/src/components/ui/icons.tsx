import type { ReactNode } from "react";

/** The icons of the site, all on the same grid of 24 by 24. They are decoration only. */

function Icon({ children, weight = 1.75 }: { children: ReactNode; weight?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function ArrowRight() {
  return (
    <Icon weight={2}>
      <path d="M6 12h12m-5-5 5 5-5 5" />
    </Icon>
  );
}

export function ArrowLeft() {
  return (
    <Icon weight={2}>
      <path d="M18 12H6m5-5-5 5 5 5" />
    </Icon>
  );
}

/** For a link that leaves this site. */
export function ArrowOut() {
  return (
    <Icon>
      <path d="M8 16 16.5 7.5M9 7h8v8" />
    </Icon>
  );
}

export function Play() {
  return (
    <Icon weight={2}>
      <path d="M8.5 6.5v11l9-5.5-9-5.5Z" fill="currentColor" />
    </Icon>
  );
}

export function Pause() {
  return (
    <Icon weight={2.75}>
      <path d="M9 7v10M15 7v10" />
    </Icon>
  );
}

export function Replay() {
  return (
    <Icon weight={2}>
      <path d="M6 8.5A7.5 7.5 0 1 1 4.6 13M6 4v4.6h4.6" />
    </Icon>
  );
}

export function Menu() {
  return (
    <Icon weight={2}>
      <path d="M5 9h14M5 15h14" />
    </Icon>
  );
}

export function Close() {
  return (
    <Icon weight={2}>
      <path d="m6.5 6.5 11 11m0-11-11 11" />
    </Icon>
  );
}

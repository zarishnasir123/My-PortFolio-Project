import styles from "./LogoMark.module.css";

export interface LogoMarkProps {
  className?: string;
}

/**
 * The mark of the site: a Z drawn as the way of a request. It starts at a node and
 * arrives at the heart that is also on the laptop. Inside an element with the
 * attribute data-logo it is drawn again when the pointer comes over that element.
 */
export default function LogoMark({ className = "" }: LogoMarkProps) {
  return (
    <svg className={`${styles.mark} ${className}`} viewBox="0 0 48 48" fill="none" aria-hidden>
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="10" cy="11" r="5" strokeWidth="4.4" />
        <path className={styles.way} d="M17 11h19.5l-25 27H24" strokeWidth="5.6" pathLength="1" />
      </g>
      <path
        className={styles.heart}
        d="M37.2 46c-6.2-4-8.9-6.9-8.9-10.3a5 5 0 0 1 8.9-3.1 5 5 0 0 1 8.9 3.1c0 3.4-2.7 6.3-8.9 10.3Z"
        fill="currentColor"
      />
    </svg>
  );
}

"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode, type Ref } from "react";

import { revealOnScroll } from "@/lib/animation/reveal";

import styles from "./Reveal.module.css";

export interface RevealProps {
  children: ReactNode;
  as?: "div" | "h1" | "h2" | "p" | "ul" | "ol" | "dl" | "li" | "figure";
  id?: string;
  className?: string;
  style?: CSSProperties;
  /**
   * "rise": the whole element fades in and comes up a little.
   * "lines": every <RevealLine> in it comes up from behind an edge, one after the other.
   * "none": only the attribute is set, and the stylesheet of the parent does the rest.
   */
  kind?: "rise" | "lines" | "none";
}

/** Appears when it scrolls into view. See lib/animation/reveal.ts. */
export default function Reveal({ as: Tag = "div", kind = "rise", className, ...rest }: RevealProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => (ref.current ? revealOnScroll(ref.current) : undefined), []);

  return (
    <Tag
      ref={ref as Ref<never>}
      className={[kind !== "none" && styles[kind], className].filter(Boolean).join(" ") || undefined}
      {...rest}
    />
  );
}

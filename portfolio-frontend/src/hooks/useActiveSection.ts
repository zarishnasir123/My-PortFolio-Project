"use client";

import { useEffect, useState } from "react";

/**
 * Which of these sections the visitor is reading: the last one whose top has passed the
 * middle of the window. The ids have to be in the order of the page.
 *
 * Pass a list that does not change, or the effect starts over with every render.
 */
export function useActiveSection<Id extends string>(ids: readonly Id[], enabled: boolean): Id | null {
  const [active, setActive] = useState<Id | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((section) => section !== null);
    const update = () => {
      const passed = sections.filter(
        (section) => section.getBoundingClientRect().top <= window.innerHeight / 2,
      );
      setActive((passed.at(-1)?.id as Id | undefined) ?? null);
    };

    // It reports when the top of a section crosses the middle, in either direction.
    const observer = new IntersectionObserver(update, { rootMargin: "0px 0px -50% 0px" });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [ids, enabled]);

  return active;
}

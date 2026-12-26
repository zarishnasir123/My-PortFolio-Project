"use client";

import { useEffect, useRef } from "react";

import { playsStory } from "@/lib/story/device";

/** The link that led to another page, where the window was then, and whether the story played. */
interface Left {
  link: HTMLAnchorElement;
  scroll: number;
  inStory: boolean;
}

/**
 * Whoever follows a link to a section goes on from there with the Tab key, and a screen reader
 * goes on reading there. Next.js only scrolls, and the focus would stay on the link. After
 * Back, the link that led away has the focus again.
 */
export function useSectionFocus(): void {
  const left = useRef<Left | null>(null);

  useEffect(() => {
    const focus = (hash: string) => {
      // The link to the top of the page has no name of a section in it.
      const section = document.getElementById(hash.slice(1) || "home");
      if (!section?.matches("[data-beat]")) return;
      // It can take the focus only this once. Otherwise every click into it would do that, and
      // the Tab key would begin at its start again.
      const end = () => section.removeAttribute("tabindex");
      section.addEventListener("blur", end, { once: true });
      section.addEventListener("pointerdown", end, { once: true });
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
    };
    const follow = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      const isNewTab = event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
      if (!link || isNewTab || link.origin !== location.origin) return;
      if (link.pathname !== location.pathname) {
        left.current = { link, scroll: window.scrollY, inStory: playsStory() };
        // With a section in the address, Back would go to its start, and not to the place
        // that the visitor has left.
        if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
        return;
      }
      // The menu on a phone gives the focus back to its button first.
      requestAnimationFrame(() => focus(link.hash));
    };

    // The browser puts the window where it was only after this effect. Where the address names a
    // section, the window need not be there: somebody may have come back, or be writing already.
    const arrival = requestAnimationFrame(() => {
      const from = left.current;
      left.current = null;
      if (from && Math.abs(from.scroll - window.scrollY) < 2) {
        returnTo(from);
        return;
      }
      const section = location.hash ? document.getElementById(location.hash.slice(1)) : null;
      if (!section || section.contains(document.activeElement)) return;
      if (Math.abs(section.getBoundingClientRect().top) < window.innerHeight / 2) focus(location.hash);
    });
    document.addEventListener("click", follow);
    return () => {
      cancelAnimationFrame(arrival);
      document.removeEventListener("click", follow);
    };
  }, []);
}

/**
 * The browser has put the window where it was. But somebody may have turned the phone on the
 * other page, and then this one has other heights: the same place belongs to another project.
 */
function returnTo({ link, inStory }: Left): void {
  const focus = () => link.focus({ preventScroll: true });
  if (playsStory() && !inStory) {
    // The story goes to whatever gets the focus, as soon as it has drawn its first picture.
    requestAnimationFrame(focus);
    return;
  }
  if (inStory && !playsStory()) link.closest("[data-step]")?.scrollIntoView();
  focus();
}

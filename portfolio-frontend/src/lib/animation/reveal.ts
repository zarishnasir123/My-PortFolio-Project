/**
 * Lets something appear when it scrolls into view.
 *
 * Nothing is hidden by the server. Only when this script runs does an element that is
 * still below the window get data-reveal="waiting", and the stylesheet of the element
 * says what that looks like. So without JavaScript, or when it fails, all of the page
 * can be read. The browser lays out the scenes of the story late, and until then what is in
 * them has no size. That waits too.
 */
let observer: IntersectionObserver | undefined;

export function revealOnScroll(element: HTMLElement): () => void {
  // One observer for the whole page is enough. In the story the texts of a phone stay at the
  // bottom of the window, so nothing may wait there until it has come up further.
  const isStory = document.documentElement.hasAttribute("data-story");
  observer ??= new IntersectionObserver(update, { rootMargin: isStory ? "0px" : "0px 0px -12% 0px" });
  observer.observe(element);
  return () => observer?.unobserve(element);
}

function update(entries: IntersectionObserverEntry[]): void {
  for (const { target, isIntersecting, boundingClientRect } of entries) {
    const element = target as HTMLElement;
    if (!isIntersecting && (boundingClientRect.top > 0 || boundingClientRect.width === 0)) {
      element.dataset.reveal = "waiting";
      continue;
    }
    // What was in view from the start never waited, so it does not appear either.
    if (element.dataset.reveal === "waiting") element.dataset.reveal = "shown";
    observer?.unobserve(element);
  }
}

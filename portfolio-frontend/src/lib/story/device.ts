/**
 * Decides whether this device plays the story in 3D. When in doubt, the page without it is
 * fine: it has the same texts, the same pictures, and a still picture of the desk.
 *
 * It runs in the <head>, before anything is painted, because the two pages have different
 * heights. The stylesheets ask for the attribute data-story. The page asks again when
 * somebody turns their phone, because the story needs some height.
 */
export const STORY_SCRIPT = `(window.askForStory=function(){var n=navigator,c=n.connection||{};document.documentElement.toggleAttribute("data-story",matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 30rem)").matches&&(n.hardwareConcurrency||8)>=4&&(n.deviceMemory||8)>=4&&!c.saveData&&!/2g/.test(c.effectiveType||""))})()`;

declare global {
  interface Window {
    askForStory?: () => void;
  }
}

export function playsStory(): boolean {
  return document.documentElement.hasAttribute("data-story");
}

/**
 * Runs something that may start or end the story, and says whether it has. The other page has
 * other heights, so the visitor would end up somewhere else. This keeps them in their section.
 */
function change(run: () => void): boolean {
  const before = playsStory();
  // Only the sections of the landing page have the mark. A case study that somebody has left
  // is still in the document.
  const section = [...document.querySelectorAll("[data-beat]")].findLast(
    (element) => element.getBoundingClientRect().top < window.innerHeight / 2,
  );
  run();
  if (playsStory() === before) return false;
  section?.scrollIntoView({ behavior: "instant" });
  return true;
}

/** For everything that turns out later, such as a missing graphics card. */
export function giveUpStory(): void {
  change(() => {
    delete window.askForStory;
    document.documentElement.removeAttribute("data-story");
  });
}

/**
 * Calls back when the story starts or ends: when somebody turns their phone, and while the
 * page is printed. A window that only gets lower or higher does not count, because the
 * keyboard of a phone does that too.
 */
export function onStoryChange(callback: () => void): () => void {
  const ask = () => {
    if (change(() => window.askForStory?.())) callback();
  };
  let width = window.innerWidth;
  const resize = () => {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    ask();
  };
  // On paper all texts have to be there at once.
  const print = () => {
    if (change(() => document.documentElement.removeAttribute("data-story"))) callback();
  };

  // Somebody may have turned the phone on another page and come here afterwards.
  ask();
  window.addEventListener("resize", resize);
  window.addEventListener("beforeprint", print);
  window.addEventListener("afterprint", ask);
  return () => {
    window.removeEventListener("resize", resize);
    window.removeEventListener("beforeprint", print);
    window.removeEventListener("afterprint", ask);
  };
}

/** The slow part of the question, because the browser has to start its 3D graphics for it. */
export function hasGraphicsCard(): boolean {
  // Null when there is no WebGL, and also when the processor would have to do the work of a
  // graphics card.
  const context = document
    .createElement("canvas")
    .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  context?.getExtension("WEBGL_lose_context")?.loseContext();
  return context !== null;
}

export async function pageHasLoaded(): Promise<void> {
  if (document.readyState === "complete") return;
  await new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));
}

/**
 * Waits until the loader has written the name and the browser has nothing better to do.
 * Starting 3D keeps the browser busy for a moment, and now nobody notices it: the name
 * stands still, and the curtain is still down.
 */
export async function pageIsCalm(): Promise<void> {
  const moving = [...document.querySelectorAll("[data-wait]")].flatMap((element) =>
    element.getAnimations({ subtree: true }),
  );
  await Promise.allSettled(moving.map((animation) => animation.finished));
  await new Promise<void>((resolve) => {
    // Older versions of Safari do not have requestIdleCallback.
    if (window.requestIdleCallback) window.requestIdleCallback(() => resolve(), { timeout: 2000 });
    else window.setTimeout(resolve, 200);
  });
}

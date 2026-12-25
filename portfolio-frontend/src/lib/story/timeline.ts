import { clamp, mix, smooth } from "../animation/math.ts";

/**
 * From the scroll position of the page to the place in the story.
 *
 * The story has stops, counted from 0. Every section of the page is one or more of them.
 * While the page scrolls, the story rests at a stop, moves on to the next one, and rests
 * again. A place of 3.5 is half way between the fourth stop and the fifth.
 */

/** One section: from where to where it stays in the window, in pixels of scrolling. */
export interface Stretch {
  start: number;
  end: number;
  steps: number;
}

/** One stop: the story rests while the page is between these two. */
export interface Rest {
  from: number;
  to: number;
}

/** This share of a step is spent on the way to the next one. */
const ON_THE_WAY = 0.5;

export function restsOf(stretches: readonly Stretch[]): Rest[] {
  return stretches.flatMap(({ start, end, steps }) => {
    const length = (end - start) / steps;
    return Array.from({ length: steps }, (_, step) => ({
      // At its ends a section has the way to its neighbours, so it needs none there.
      from: start + length * (step + (step === 0 ? 0 : ON_THE_WAY / 2)),
      to: start + length * (step + 1 - (step === steps - 1 ? 0 : ON_THE_WAY / 2)),
    }));
  });
}

/** Where the story is. It arrives gently at every stop. */
export function placeAt(rests: readonly Rest[], scroll: number): number {
  const next = rests.findIndex(({ to }) => scroll <= to);
  if (next === -1) return Math.max(0, rests.length - 1);
  if (next === 0 || scroll >= rests[next].from) return next;
  return next - 1 + smooth(scroll, rests[next - 1].to, rests[next].from);
}

/**
 * The same without any rest: an even way from the middle of one stop to the middle of the
 * next. The difference between the two keeps the picture alive while the story rests.
 */
export function evenPlaceAt(rests: readonly Rest[], scroll: number): number {
  const middles = rests.map(({ from, to }) => (from + to) / 2);
  const next = middles.findIndex((middle) => scroll < middle);
  if (next === -1) return Math.max(0, rests.length - 1);
  if (next === 0) return 0;
  const share = (scroll - middles[next - 1]) / (middles[next] - middles[next - 1]);
  return next - 1 + clamp(share, 0, 1);
}

/** Where to scroll so that the story rests at a stop. */
export function scrollFor(rests: readonly Rest[], stop: number): number {
  const { from, to } = rests[stop];
  return mix(from, to, 0.5);
}

/** How much of a stop is there: 1 while the story rests at it, and 0 from "reach" stops away. */
export function presence(place: number, stop: number, reach = 1): number {
  return 1 - smooth(Math.abs(place - stop), 0, reach);
}

/** A number that every stop has its own value for, at any place between them. */
export function valueAt(values: readonly number[], place: number): number {
  const stop = clamp(Math.floor(place), 0, values.length - 1);
  const next = Math.min(stop + 1, values.length - 1);
  return mix(values[stop], values[next], clamp(place - stop, 0, 1));
}

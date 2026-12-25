/** The few formulas that every movement on this site is made of. */

export function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export function mix(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

/** 0 before a stretch and 1 after it. In between it sets off and arrives gently. */
export function smooth(value: number, from = 0, to = 1): number {
  const share = clamp((value - from) / (to - from), 0, 1);
  return share * share * (3 - 2 * share);
}

/** The same, but it goes a little too far at the end and comes back, like something that lands. */
export function land(value: number, from = 0, to = 1): number {
  const rest = 1 - clamp((value - from) / (to - from), 0, 1);
  return 1 - rest * rest * (2.4 * rest - 1.4);
}

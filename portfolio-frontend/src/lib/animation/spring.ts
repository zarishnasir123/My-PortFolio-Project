/** A value on its way to a target. */
export interface Follower {
  value: number;
  speed: number;
}

/**
 * Moves a value towards its target like a critically damped spring: it sets off
 * gently, never overshoots, and also stays smooth when the target jumps.
 *
 * This is the exact solution of the spring for the length of the step and not an
 * approximation, so 60 and 144 frames per second give the same movement. Time and step
 * are in seconds.
 */
export function follow(follower: Follower, target: number, time: number, step: number): void {
  const rate = 2 / time;
  const distance = follower.value - target;
  const push = (follower.speed + rate * distance) * step;
  const decay = Math.exp(-rate * step);
  follower.value = target + (distance + push) * decay;
  follower.speed = (follower.speed - rate * push) * decay;
}

/** Puts a value somewhere at once, without any movement. */
export function settle(follower: Follower, value: number): void {
  follower.value = value;
  follower.speed = 0;
}

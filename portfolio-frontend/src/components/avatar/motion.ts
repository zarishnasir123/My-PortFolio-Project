import { follow, type Follower } from "../../lib/animation/spring.ts";

/**
 * How the avatar moves, as plain numbers.
 *
 * Nothing here knows about React or three.js, so all of it runs in the tests.
 * Angles are in degrees. Yaw is positive towards the right side of the screen,
 * pitch is positive downwards, the same as in the model file.
 */

/** How far the head and the eyes turn, each way. */
export interface MotionRange {
  headYaw: number;
  headPitch: number;
  eyeYaw: number;
  eyePitchUp: number;
  eyePitchDown: number;
}

/** Used for every value that the model file does not bring along. */
export const DEFAULT_RANGE: MotionRange = {
  headYaw: 15,
  headPitch: 8,
  eyeYaw: 14,
  eyePitchUp: 6,
  eyePitchDown: 10,
};

export interface Pose {
  headYaw: number;
  headPitch: number;
  eyeYaw: number;
  eyePitch: number;
  /** 0 is open, 1 is closed. */
  blink: number;
  /** 0 is the usual face, 1 is a full smile. */
  smile: number;
  /** How far the neck follows the head: 1 is as far as the head turns to the right. */
  neck: number;
}

/** A direction to look in. */
export interface Gaze {
  yaw: number;
  pitch: number;
}

export const STRAIGHT_AHEAD: Gaze = { yaw: 0, pitch: 0 };

// The time constants of the springs, in seconds. The eyes arrive first and the
// head follows, the way people look at things.
const HEAD_TIME = 0.34;
const EYE_TIME = 0.1;
const SMILE_TIME = 0.28;

/** The head does this share of a turn, and the eyes do the rest. */
const HEAD_SHARE = 0.5;

/** To the sides the head stops at this share of its range. Further round, her face gets flat. */
const HEAD_YAW_REACH = 0.8;

/** How far the eyelids close when she looks all the way down. Without this she would stare. */
const LOWERED_LIDS = 0.32;

/**
 * The longest step that one frame may take. Frames are drawn only when something
 * moves, so the first one after a pause reports a very long time.
 */
const MAX_STEP = 1 / 20;

/** Closer than this, nobody sees a difference, and the drawing can stop. */
const STILL_DISTANCE = 0.02;
const STILL_SPEED = 0.05;

// One blink, in seconds.
const BLINK_CLOSE = 0.07;
const BLINK_HOLD = 0.04;
const BLINK_OPEN = 0.15;
export const BLINK_LENGTH = BLINK_CLOSE + BLINK_HOLD + BLINK_OPEN;

/** Reads the range from the model file. A missing or odd value gets the default. */
export function readRange(source: unknown): MotionRange {
  const given = (typeof source === "object" && source !== null ? source : {}) as Record<
    string,
    unknown
  >;
  const range = { ...DEFAULT_RANGE };
  for (const key of Object.keys(range) as (keyof MotionRange)[]) {
    const value = given[key];
    if (typeof value === "number" && value > 0 && value <= 45) range[key] = value;
  }
  return range;
}

/** Follows the value up to about half the limit, then eases in and never passes it. */
export function softLimit(value: number, limit: number): number {
  return limit * Math.tanh(value / limit);
}

/**
 * The direction from the face to a point on the screen.
 *
 * The point is taken to lie on a pane of glass in front of the face. depth is the
 * distance to that glass in the same pixels as dx and dy: a smaller one makes the
 * avatar react more strongly.
 */
export function gazeTowards(dx: number, dy: number, depth: number): Gaze {
  const degrees = 180 / Math.PI;
  return {
    yaw: Math.atan2(dx, depth) * degrees,
    pitch: Math.atan2(dy, depth) * degrees,
  };
}

/** How closed the eyelids are, by the seconds since the blink began. */
export function blinkAmount(elapsed: number): number {
  if (elapsed <= 0 || elapsed >= BLINK_LENGTH) return 0;
  if (elapsed < BLINK_CLOSE) return ease(elapsed / BLINK_CLOSE);
  if (elapsed < BLINK_CLOSE + BLINK_HOLD) return 1;
  return 1 - ease((elapsed - BLINK_CLOSE - BLINK_HOLD) / BLINK_OPEN);
}

/**
 * The time from the start of one blink to the start of the next, in seconds.
 * Now and then the second one follows as soon as the eyes are open again.
 */
export function nextBlinkDelay(random: () => number = Math.random): number {
  return random() < 0.14 ? BLINK_LENGTH + 0.08 : 2.4 + random() * 3.8;
}

function ease(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Everything about the avatar that changes over time. */
export class AvatarMotion {
  readonly pose: Pose = {
    headYaw: 0,
    headPitch: 0,
    eyeYaw: 0,
    eyePitch: 0,
    blink: 0,
    smile: 0,
    neck: 0,
  };

  private readonly headYaw: Follower = { value: 0, speed: 0 };
  private readonly headPitch: Follower = { value: 0, speed: 0 };
  private readonly eyeYaw: Follower = { value: 0, speed: 0 };
  private readonly eyePitch: Follower = { value: 0, speed: 0 };
  private readonly smile: Follower = { value: 0, speed: 0 };
  private smileTarget = 0;
  /** Seconds since the current blink began, or null with the eyes open. */
  private blinkTime: number | null = null;

  private readonly range: MotionRange;

  constructor(range: MotionRange = DEFAULT_RANGE) {
    this.range = range;
  }

  startBlink(): void {
    this.blinkTime ??= 0;
  }

  setSmile(smiling: boolean): void {
    this.smileTarget = smiling ? 1 : 0;
  }

  /**
   * Moves everything one frame on. True as long as another frame is needed. The posture is how
   * she holds her head besides: it turns by that much, and her eyes stay on what they look at.
   */
  step(seconds: number, gaze: Gaze, posture: Gaze = STRAIGHT_AHEAD): boolean {
    const step = Math.min(Math.max(seconds, 0), MAX_STEP);
    const { range, pose } = this;

    const headYaw = softLimit(gaze.yaw * HEAD_SHARE + posture.yaw, range.headYaw * HEAD_YAW_REACH);
    const headPitch = softLimit(gaze.pitch * HEAD_SHARE + posture.pitch, range.headPitch);
    follow(this.headYaw, headYaw, HEAD_TIME, step);
    follow(this.headPitch, headPitch, HEAD_TIME, step);

    // The eyes make up for what the head has not turned yet. So they jump ahead
    // when the target moves, and drift back while the head catches up.
    const eyeYaw = softLimit(gaze.yaw - this.headYaw.value, range.eyeYaw);
    const missingPitch = gaze.pitch - this.headPitch.value;
    const eyePitch = softLimit(
      missingPitch,
      missingPitch < 0 ? range.eyePitchUp : range.eyePitchDown,
    );
    follow(this.eyeYaw, eyeYaw, EYE_TIME, step);
    follow(this.eyePitch, eyePitch, EYE_TIME, step);

    follow(this.smile, this.smileTarget, SMILE_TIME, step);

    if (this.blinkTime !== null) {
      this.blinkTime += step;
      if (this.blinkTime >= BLINK_LENGTH) this.blinkTime = null;
    }

    pose.headYaw = this.headYaw.value;
    pose.headPitch = this.headPitch.value;
    pose.eyeYaw = this.eyeYaw.value;
    pose.eyePitch = this.eyePitch.value;
    pose.smile = this.smile.value;
    pose.neck = this.headYaw.value / range.headYaw;
    const lowered = LOWERED_LIDS * Math.max(0, this.eyePitch.value / range.eyePitchDown);
    pose.blink = Math.max(lowered, this.blinkTime === null ? 0 : blinkAmount(this.blinkTime));

    return !(
      this.blinkTime === null &&
      isStill(this.headYaw, headYaw) &&
      isStill(this.headPitch, headPitch) &&
      isStill(this.eyeYaw, eyeYaw) &&
      isStill(this.eyePitch, eyePitch) &&
      isStill(this.smile, this.smileTarget)
    );
  }
}

function isStill(follower: Follower, target: number): boolean {
  return (
    Math.abs(follower.value - target) < STILL_DISTANCE && Math.abs(follower.speed) < STILL_SPEED
  );
}

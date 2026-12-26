import { clamp, mix, smooth } from "../../lib/animation/math.ts";
import { follow, type Follower } from "../../lib/animation/spring.ts";

import { STRAIGHT_AHEAD, type Gaze } from "./motion.ts";

/** The cursor as seen from her eyes: how far to the right and down, in units of the scene. */
export interface Offset {
  x: number;
  y: number;
}

/** What she does with her face at this moment. The gaze is seen from the visitor's place. */
export interface Look {
  gaze: Gaze;
  /** How she holds her head meanwhile. */
  posture: Gaze;
  smile: boolean;
  /** True in a frame where she should blink. */
  blink: boolean;
}

interface Glance {
  gaze: Gaze;
  seconds: number;
  smile?: boolean;
}

/** Her laptop stands at her side, and the cat is on her hoodie. She does not turn all the way. */
const LAPTOP: Gaze = { yaw: -15, pitch: 12 };
const HOODIE: Gaze = { yaw: -1, pitch: 26 };

/** In this area around her the cursor is close to her: from its middle, half of its size. */
const CLOSE = { down: 0.35, width: 0.62, height: 0.95 };

/** A cursor that moves far away gets a glance: only so often, and only by so many degrees. */
const FAR = { every: 7, rest: 1.2, yaw: 13, pitch: 7 };

/** She breathes and the camera sways, so less than this is no movement of the cursor. */
const TRACE = 0.01;

/** Now and then she holds her head a little differently, by up to so many degrees. */
const POSTURE = { yaw: 4.5, pitch: 2.2, time: 1.3 };

/** When two looks are this far from each other, she often blinks on the way, like anybody. */
const BLINK_AT = 9;

/**
 * How she looks around while she sits beside a text: mostly at the visitor.
 *
 * On the front page her eyes follow the cursor. Here the cursor is over the text or at the
 * edge of the window most of the time, and nobody real would stare there all the time. So
 * now it only gets a glance now and then, and it has her attention when it comes to her.
 *
 * Nothing here knows about React or three.js, so all of it runs in the tests.
 */
export class Company {
  private time = 0;
  private now: Glance = { gaze: STRAIGHT_AHEAD, seconds: 0 };
  private until = 0;
  private plan: Glance[] = [];
  /** While this lasts, the cursor cannot distract her. */
  private busyUntil = 0;

  /** Where the cursor was when it moved for the last time. */
  private seen: Offset | null = null;
  private lastMove = -Infinity;
  private lastGlance = -Infinity;
  /** For how many seconds she has been following the cursor by now. */
  private followed = 0;

  /** The eyes of somebody who looks at you are never completely still. */
  private flicker: Gaze = STRAIGHT_AHEAD;
  private nextFlicker = 0;

  private posture: Gaze = STRAIGHT_AHEAD;
  private nextPosture = 2;
  private readonly postureYaw: Follower = { value: 0, speed: 0 };
  private readonly posturePitch: Follower = { value: 0, speed: 0 };

  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  /** The visitor has come to her: she looks up from her laptop, and smiles. */
  welcome(): void {
    this.begin([
      { gaze: LAPTOP, seconds: 0.7 },
      { gaze: STRAIGHT_AHEAD, seconds: 3.2, smile: true },
    ]);
  }

  /** Somebody has petted the cat on her hoodie. */
  enjoy(): void {
    this.begin([
      { gaze: HOODIE, seconds: 0.9, smile: true },
      { gaze: STRAIGHT_AHEAD, seconds: 2.4, smile: true },
    ]);
  }

  /** There is something to read on her laptop. */
  read(): void {
    this.begin([
      { gaze: LAPTOP, seconds: 1.3 },
      { gaze: STRAIGHT_AHEAD, seconds: 2.4, smile: true },
    ]);
  }

  /**
   * Moves her attention one frame on. The cursor is null while there is none, and "towards"
   * is the gaze that would meet it.
   */
  step(seconds: number, cursor: Offset | null, towards: Gaze): Look {
    this.time += seconds;
    const { time } = this;
    const before = this.now;

    const close = cursor ? closeness(cursor) : 0;
    const rest = time - this.lastMove;
    const moves = this.hasMoved(cursor);
    if (moves) this.lastMove = time;

    if (moves && close < 0.2 && rest > FAR.rest && time > this.busyUntil) {
      if (time - this.lastGlance > FAR.every) {
        this.lastGlance = time;
        this.look({
          gaze: {
            yaw: clamp(towards.yaw * 0.4, -FAR.yaw, FAR.yaw),
            pitch: clamp(towards.pitch * 0.4, -FAR.pitch, FAR.pitch),
          },
          seconds: 0.7 + this.random() * 0.5,
        });
      }
    }
    if (time > this.until) this.look(this.plan.shift() ?? this.next());

    // She follows what is close to her, but not for ever, and not when it lies there.
    const isFollowing = close > 0.5 && time - this.lastMove < 1.5;
    this.followed = clamp(this.followed + (isFollowing ? seconds : -2 * seconds), 0, 8);
    const interest = 1 - 0.65 * smooth(this.followed, 4, 7);
    const fresh = 1 - smooth(time - this.lastMove, 2.5, 4);
    const share = time < this.busyUntil ? 0 : close * interest * fresh;

    const own = this.now.gaze;
    const { flicker } = this;
    const isWithVisitor = own === STRAIGHT_AHEAD;
    if (isWithVisitor && time > this.nextFlicker) {
      this.flicker = { yaw: (this.random() - 0.5) * 2.6, pitch: (this.random() - 0.5) * 1.8 };
      this.nextFlicker = time + 0.6 + this.random() * 1.4;
    }
    if (time > this.nextPosture) {
      this.posture = {
        yaw: (this.random() * 2 - 1) * POSTURE.yaw,
        pitch: (this.random() * 2 - 1) * POSTURE.pitch,
      };
      this.nextPosture = time + 2.4 + this.random() * 3.6;
    }
    follow(this.postureYaw, this.posture.yaw, POSTURE.time, seconds);
    follow(this.posturePitch, this.posture.pitch, POSTURE.time, seconds);
    const jump = Math.hypot(own.yaw - before.gaze.yaw, own.pitch - before.gaze.pitch);
    return {
      gaze: {
        yaw: mix(own.yaw + (isWithVisitor ? flicker.yaw : 0), towards.yaw, share),
        pitch: mix(own.pitch + (isWithVisitor ? flicker.pitch : 0), towards.pitch, share),
      },
      posture: { yaw: this.postureYaw.value, pitch: this.posturePitch.value },
      smile: this.now.smile ?? false,
      blink: this.now !== before && jump > BLINK_AT && share < 0.5 && this.random() < 0.55,
    };
  }

  private begin(plan: Glance[]): void {
    this.plan = plan;
    this.until = this.time;
    this.busyUntil = this.time + plan.reduce((sum, { seconds }) => sum + seconds, 0);
  }

  private look(glance: Glance): void {
    this.now = glance;
    this.until = this.time + glance.seconds;
  }

  /** What she does by herself: a while with the visitor, then a short look at something else. */
  private next(): Glance {
    const { random } = this;
    if (this.now.gaze !== STRAIGHT_AHEAD) {
      return { gaze: STRAIGHT_AHEAD, seconds: 3.2 + random() * 3.4, smile: random() < 0.3 };
    }
    const dice = random();
    if (dice < 0.4) return { gaze: LAPTOP, seconds: 0.9 + random() * 0.9 };
    if (dice < 0.8) {
      const side = random() < 0.5 ? -1 : 1;
      return {
        gaze: { yaw: side * (6 + random() * 5), pitch: random() * 9 - 5 },
        seconds: 0.5 + random() * 0.5,
      };
    }
    return { gaze: STRAIGHT_AHEAD, seconds: 2 + random() * 2, smile: true };
  }

  private hasMoved(cursor: Offset | null): boolean {
    const { seen } = this;
    if (cursor && seen && Math.hypot(cursor.x - seen.x, cursor.y - seen.y) < TRACE) return false;
    this.seen = cursor && { ...cursor };
    return cursor !== null && seen !== null;
  }
}

/** 1 for a cursor on her or right next to her, and 0 from a certain distance on. */
function closeness({ x, y }: Offset): number {
  return 1 - smooth(Math.hypot(x / CLOSE.width, (y - CLOSE.down) / CLOSE.height), 0.65, 1);
}

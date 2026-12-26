import { clamp, mix, smooth } from "../animation/math.ts";
import { follow, type Follower } from "../animation/spring.ts";
import { blinkAmount, BLINK_LENGTH } from "../../components/avatar/motion.ts";

/**
 * The cat that is stitched on her hoodie, as plain numbers.
 *
 * Nothing here knows about three.js, so all of it runs in the tests. Lengths are in units of
 * the 3D scene, from the middle between its eyes to the right and down. Times are in seconds.
 */

/** Everything about it that changes, for the shader in stage/hoodie.ts. */
export interface CatPose {
  /** Where its pupils are, from -1 to 1 each way, and how wide they are. */
  lookX: number;
  lookY: number;
  pupils: number;
  /**
   * How far the upper lids are down, from 0 to 1, and how much they hang at the outer corners.
   * Below 0 they slope towards the nose, as on a cross cat.
   */
  lids: number;
  slope: number;
  /** 1 with the eyes of a happy cat. */
  happy: number;
  /** How far the word above it has turned from PATHETIC to PURRFECT. */
  word: number;
  /** How far the purring moves it to the side, in units. */
  purr: number;
}

/** What it says to a pet, as an API would. */
export interface CatAnswer {
  status: 200 | 429;
  body: { pets: number; mood: string } | { detail: string };
}

/** The part of the print where the cursor strokes it, from the middle between its eyes. */
const COAT = { left: -0.31, right: 0.31, top: -0.14, bottom: 0.13 };

/** So many pets in so many seconds are fine. After that it wants to be left alone. */
const LIMIT = { pets: 5, seconds: 8, pause: 6 };

const HAPPY_TIME = 3.2;
/** How long the answer is on the screen of the laptop. */
const ANSWER_TIME = 4.6;

/** Whoever goes back and forth so often in this time strokes it. Each way has this length. */
const STROKE = { turns: 3, seconds: 1.5, length: 0.05 };
/** Somebody who goes on stroking keeps it happy, and that counts only so often. */
const STROKE_PAUSE = 2;

/** She breathes and the camera sways, so less than this is no movement of the cursor. */
const TRACE = 0.01;

/** Without a movement of the cursor it looks around for a while, and then falls asleep. */
const BORED_AFTER = 5;
const ASLEEP_AFTER = 40;

/** The word needs this long to turn from one to the other. */
const WORD_TIME = 0.9;

export class Cat {
  readonly pose: CatPose = {
    lookX: 0,
    lookY: 0,
    pupils: 0.45,
    lids: 0.34,
    slope: 0.12,
    happy: 0,
    word: 0,
    purr: 0,
  };
  /** What it said to the last pet, for as long as anybody should see it. */
  answer: CatAnswer | null = null;

  private time = 0;
  private count = 0;
  private lastPets: number[] = [];
  private happyUntil = -1;
  private crossUntil = -1;
  private answerUntil = 0;

  /** Where the cursor was when it moved for the last time. */
  private seen: { x: number; y: number } | null = null;
  private lastMove = 0;
  private readonly stroke = { way: 0, from: 0, turns: [] as number[] };

  private glance = { x: 0, y: 0, until: 0 };
  private blinkTime: number | null = null;
  private nextBlink = 3;

  private readonly lookX: Follower = { value: 0, speed: 0 };
  private readonly lookY: Follower = { value: 0, speed: 0 };
  private readonly pupils: Follower = { value: this.pose.pupils, speed: 0 };
  private readonly lids: Follower = { value: this.pose.lids, speed: 0 };
  private readonly slope: Follower = { value: this.pose.slope, speed: 0 };
  private readonly happy: Follower = { value: 0, speed: 0 };

  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  pet(): void {
    const { time } = this;
    this.lastMove = time;
    this.lastPets = this.lastPets.filter((pet) => time - pet < LIMIT.seconds);
    if (time >= this.crossUntil && this.lastPets.length >= LIMIT.pets) {
      this.crossUntil = time + LIMIT.pause;
      this.lastPets = [];
      this.happyUntil = time;
    }

    this.answerUntil = time + ANSWER_TIME;
    if (time < this.crossUntil) {
      const wait = Math.ceil(this.crossUntil - time);
      // The words of Django REST Framework.
      const detail = `Request was throttled. Expected available in ${wait} second${wait === 1 ? "" : "s"}.`;
      this.answer = { status: 429, body: { detail } };
      return;
    }
    this.count += 1;
    this.lastPets.push(time);
    this.happyUntil = time + HAPPY_TIME;
    this.answer = { status: 200, body: { pets: this.count, mood: "purrfect" } };
  }

  /** Somebody comes to it. Then it is awake for a while, also without a cursor. */
  wake(): void {
    this.lastMove = this.time;
  }

  /** Moves everything one frame on. The cursor is null while there is none, as on a phone. */
  step(seconds: number, cursor: { x: number; y: number } | null): void {
    this.time += seconds;
    const { time, pose } = this;
    this.watch(cursor);
    if (this.answer && time > this.answerUntil) this.answer = null;

    const isHappy = time < this.happyUntil;
    const isCross = time < this.crossUntil;
    const rest = time - this.lastMove;
    const isAsleep = rest > ASLEEP_AFTER;
    const looksAtCursor = cursor !== null && rest < BORED_AFTER;
    const near = looksAtCursor ? 1 - smooth(Math.hypot(cursor.x, cursor.y), 0.25, 0.75) : 0;

    let look = this.lookAround();
    if (looksAtCursor) {
      const far = Math.hypot(cursor.x, cursor.y, 0.3);
      look = { x: cursor.x / far, y: cursor.y / far };
      // It turns away from somebody whom it does not want to see now.
      if (isCross) look = { x: look.x < 0 ? 0.9 : -0.9, y: -0.35 };
    }
    follow(this.lookX, look.x, 0.14, seconds);
    follow(this.lookY, look.y, 0.14, seconds);
    follow(this.pupils, isCross ? 0.26 : mix(0.44, 0.74, near), 0.3, seconds);
    follow(this.lids, isAsleep ? 1 : isCross ? 0.46 : mix(0.34, 0.02, near), isAsleep ? 1.6 : 0.22, seconds);
    follow(this.slope, isCross ? -0.34 : 0.12, 0.2, seconds);
    follow(this.happy, isHappy ? 1 : 0, isHappy ? 0.1 : 0.3, seconds);

    pose.lookX = this.lookX.value;
    pose.lookY = this.lookY.value;
    pose.pupils = this.pupils.value;
    pose.lids = clamp(mix(this.lids.value, 1, this.blink(seconds)), 0, 1);
    pose.slope = this.slope.value;
    pose.happy = clamp(this.happy.value, 0, 1);
    pose.word = clamp(pose.word + (isHappy ? seconds : -seconds) / WORD_TIME, 0, 1);
    pose.purr = Math.sin(time * 2 * Math.PI * 13) * 0.0011 * pose.happy;
  }

  /** Notices whether the cursor moves, and whether it goes back and forth on the coat. */
  private watch(cursor: { x: number; y: number } | null): void {
    const { seen, stroke, time } = this;
    if (cursor && seen && Math.hypot(cursor.x - seen.x, cursor.y - seen.y) < TRACE) return;
    this.seen = cursor && { ...cursor };
    if (!cursor || !seen) return;
    this.lastMove = time;

    const isOnCoat =
      cursor.x > COAT.left && cursor.x < COAT.right && cursor.y > COAT.top && cursor.y < COAT.bottom;
    if (!isOnCoat) {
      stroke.way = 0;
      stroke.turns = [];
      return;
    }
    const way = Math.sign(cursor.x - stroke.from);
    if (stroke.way === 0) {
      stroke.way = Math.sign(cursor.x - seen.x);
      stroke.from = cursor.x;
    } else if (way === stroke.way) {
      stroke.from = cursor.x;
    } else if (Math.abs(cursor.x - stroke.from) > STROKE.length) {
      stroke.way = way;
      stroke.from = cursor.x;
      stroke.turns = [...stroke.turns.filter((turn) => time - turn < STROKE.seconds), time];
    }
    if (stroke.turns.length < STROKE.turns) return;
    stroke.turns = [];
    if (time < this.crossUntil) return;
    if (time - (this.lastPets.at(-1) ?? -Infinity) > STROKE_PAUSE) this.pet();
    else this.happyUntil = time + HAPPY_TIME;
  }

  /** Where it looks when there is nothing to look at: mostly ahead. */
  private lookAround(): { x: number; y: number } {
    const { glance, time, random } = this;
    if (time > glance.until) {
      const isAhead = random() < 0.5;
      glance.x = isAhead ? 0 : (random() < 0.5 ? -1 : 1) * (0.45 + random() * 0.5);
      glance.y = isAhead ? 0 : random() * 0.7 - 0.35;
      glance.until = time + (isAhead ? 1.8 + random() * 2.6 : 0.7 + random() * 1.3);
    }
    return glance;
  }

  private blink(seconds: number): number {
    if (this.time > this.nextBlink) {
      this.blinkTime = 0;
      this.nextBlink = this.time + 3 + this.random() * 4;
    }
    if (this.blinkTime === null) return 0;
    this.blinkTime += seconds;
    if (this.blinkTime > BLINK_LENGTH) this.blinkTime = null;
    return this.blinkTime === null ? 0 : blinkAmount(this.blinkTime);
  }
}

import { mix, smooth } from "../animation/math.ts";
import type { Point, ShotPlan } from "./camera.ts";

/**
 * The script of the story: what the visitor sees at every stop.
 *
 * It is a list of still pictures. Everything between two of them, the camera and all that
 * moves in front of it, is mixed from the picture before and the one after.
 */

export type BeatId = "home" | "about" | "projects" | "skills" | "journey" | "approach" | "contact";

/** The small worlds that grow out of the keyboard, one for each project. */
export type WorldId = "city" | "workflow" | "shelf" | "court";

/** What is inside the laptop, one layer for each group of skills. */
export type LayerId = "keys" | "backend" | "database" | "messaging" | "testing" | "gears";

/** The part of the desk that is there. Further out it fades into the page. */
export interface Island {
  x: number;
  z: number;
  /** Half of its size. */
  width: number;
  depth: number;
}

/**
 * The island on the way from one to another. The desk first grows to where the story goes, and
 * then leaves the place where it was. So whatever the camera flies over stands on wood.
 */
export function mixIslands(from: Island, to: Island, share: number): Island {
  const ahead = smooth(share, 0, 0.5);
  const behind = smooth(share, 0.5, 1);
  const between = (low: number, high: number, nextLow: number, nextHigh: number) => {
    const start = mix(low, nextLow, nextLow < low ? ahead : behind);
    const end = mix(high, nextHigh, nextHigh > high ? ahead : behind);
    return { middle: (start + end) / 2, half: (end - start) / 2 };
  };
  const across = between(from.x - from.width, from.x + from.width, to.x - to.width, to.x + to.width);
  const deep = between(from.z - from.depth, from.z + from.depth, to.z - to.depth, to.z + to.depth);
  return { x: across.middle, z: deep.middle, width: across.half, depth: deep.half };
}

/** One step of the page, as it stands in the HTML. */
export interface Step {
  beat: BeatId;
  /** What it is about: the slug of a project, the name of a group of skills, a title. */
  subject: string;
  /** More words for the picture, like the names of the languages. */
  details?: readonly string[];
}

export interface Cue extends Step {
  /** The position in its own beat, from 0. */
  step: number;
  wide: ShotPlan;
  /** For phones and for windows that are taller than wide: a shot for the room above the text. */
  narrow: ShotPlan;
  island: Island;
  /** Where the laptop stands: 0 in front of her, 1 at her side, 2 in front of the visitor. */
  laptop: 0 | 1 | 2;
  /** 1 while she sits at the desk, 0 when she is not to be seen. */
  seated: number;
  /** How much further up she sits, so that the print on her hoodie is above the desk. */
  raised: number;
  world: WorldId | null;
  layer: LayerId | null;
  /** How many books lie on the pile, and how many lines are in the notebook. */
  books: number;
  lines: number;
  /** Whether the things are there: the clock to the left, mug to lamp to the right, and the notebook. */
  left: number;
  right: number;
  notebook: number;
}

const WORLDS: Readonly<Record<string, WorldId>> = {
  trackpulse: "city",
  bugnova: "workflow",
  "bookmark-management-system": "shelf",
  lawflow: "court",
};

const LAYERS: Readonly<Record<string, LayerId>> = {
  Languages: "keys",
  Backend: "backend",
  Database: "database",
  Messaging: "messaging",
  Testing: "testing",
  Tools: "gears",
};

/** The top of the desk, and the places of what is on it. They are the ones in the 3D files. */
export const DESK_TOP = -0.2597;
const LAPTOP: Point = [0, DESK_TOP, 0.66];
const BOOKS: Point = [-1.55, DESK_TOP, 0.62];
const NOTEBOOK: Point = [1.62, DESK_TOP, 0.74];
/** Where she sits: right behind the desk. */
const HER: Point = [0, DESK_TOP, 0.12];

/** With this, all of the print but its lower edge is above the desk. In the first picture she sits behind the laptop. */
const UPRIGHT = 0.13;

const WHOLE_DESK: Island = { x: 0, z: 0.7, width: 5, depth: 3 };

export function writeCues(steps: readonly Step[]): Cue[] {
  return steps.map(({ beat, subject, details }, index) => {
    const own = steps.filter((step) => step.beat === beat);
    const step = index - steps.findIndex((other) => other.beat === beat);

    return {
      beat,
      subject,
      details,
      step,
      laptop: 0,
      seated: 0,
      raised: UPRIGHT,
      world: null,
      layer: null,
      books: 0,
      lines: 0,
      left: 0,
      right: 0,
      notebook: 0,
      island: WHOLE_DESK,
      ...picture(beat, step, subject, step === own.length - 1),
    };
  });
}

type Picture = Pick<Cue, "wide" | "narrow"> & Partial<Cue>;

function picture(beat: BeatId, step: number, subject: string, isLast: boolean): Picture {
  switch (beat) {
    // She sits at her desk, and the laptop looks at her.
    case "home":
      return {
        wide: shot(LAPTOP, [0, 0, -0.51], 0, 5, 3.7, 0.5, 0.885, 0.62, 0.3),
        narrow: shot(LAPTOP, [0, 0, -0.51], 0, 5, 3.7, 0.5, 0.94, 0.4, 0.8),
        seated: 1,
        raised: 0,
        left: 1,
        right: 1,
        notebook: 1,
      };

    // The laptop goes to her side, and there she sits.
    case "about":
      return {
        wide:
          step === 0
            ? shot(HER, [0, 0.5, 0], 9, 7, 3.1, 0.775, 0.61, 0.63, 0.31)
            : shot(HER, [0, 0.5, 0], 4, 8, 2.9, 0.78, 0.605, 0.65, 0.32),
        narrow:
          step === 0
            ? shot(HER, [-0.14, 0.5, 0], 7, 7, 3.1, 0.5, 0.6, 0.69, 0.6)
            : shot(HER, [-0.14, 0.5, 0], 3, 8, 2.9, 0.5, 0.6, 0.69, 0.62),
        island: { x: 0.12, z: 0.6, width: 0.85, depth: 0.95 },
        laptop: 1,
        seated: 1,
        right: 1,
      };

    // Every project is a small world on the keyboard, and its pictures are on the screen.
    case "projects": {
      const world = WORLDS[subject] ?? null;
      // The text changes sides from project to project. The first step is only the heading.
      const side = step % 2 === 0 ? 1 : -1;
      return {
        wide: shot(LAPTOP, [0, 0.15, 0.03], 14 * side, 25, 2.2, 0.5 + 0.2 * side, 0.57, 0.8, 0.48),
        narrow: shot(LAPTOP, [0, 0.14, 0.03], 7 * side, 27, 2.3, 0.5, 0.65, 1.2, 1.08),
        // The desk goes on to the side that has no text.
        island: { x: 0.52 * side, z: 0.72, width: 0.8, depth: 0.42 },
        laptop: 2,
        world,
      };
    }

    // The laptop opens up, and every group of skills is a layer in it.
    case "skills": {
      const layer = LAYERS[subject] ?? null;
      const isOpen = layer !== null && layer !== "keys";
      return {
        wide: isOpen
          ? shot(LAPTOP, [0, 0.5, 0], -28, 17, 3, 0.29, 0.56, 0.62, 0.36)
          : shot(LAPTOP, [0, 0.2, 0], -20, 22, 2.6, 0.29, 0.56, 0.86, 0.46),
        narrow: isOpen
          ? shot(LAPTOP, [0, 0.5, 0], -26, 17, 3, 0.5, 0.57, 0.74, 0.8)
          : shot(LAPTOP, [0, 0.2, 0], -16, 22, 2.6, 0.5, 0.6, 1.15, 1),
        island: { x: -0.42, z: 0.7, width: 0.73, depth: 0.46 },
        laptop: 2,
        layer,
      };
    }

    // Every step of the journey is a book on the pile.
    case "journey":
      return {
        wide: shot(BOOKS, [0, 0.2, 0], 15, 13, 2.4, 0.71, 0.58, 0.95, 0.5),
        narrow: shot(BOOKS, [0, 0.2, 0], 10, 13, 2.4, 0.5, 0.52, 1.15, 1.05),
        island: { x: BOOKS[0] + 0.4, z: 0.68, width: 0.75, depth: 0.5 },
        laptop: 2,
        // The cap comes with the last book.
        books: isLast ? Infinity : step + 1,
      };

    // The pen writes down how a project comes about.
    case "approach":
      return {
        wide: shot(NOTEBOOK, [0.02, 0, 0], -7, 52, 2.2, 0.28, 0.52, 0.88, 0.44),
        narrow: shot(NOTEBOOK, [0.02, 0, 0], -4, 52, 2.2, 0.5, 0.52, 1.2, 0.98),
        island: { x: NOTEBOOK[0] - 0.5, z: 0.74, width: 0.8, depth: 0.5 },
        laptop: 2,
        books: Infinity,
        notebook: 1,
        lines: step + 1,
      };

    // Now it is the visitor's turn: the laptop on her desk shows what they are writing.
    case "contact":
      return {
        wide: shot(LAPTOP, [0.18, 0.3, 0], -9, 12, 3, 0.735, 0.56, 0.6, 0.29),
        narrow: shot(LAPTOP, [0.12, 0.24, 0], -6, 14, 3, 0.5, 0.56, 0.86, 0.66),
        island: { x: 0.42, z: 0.7, width: 0.92, depth: 1 },
        laptop: 2,
        right: 1,
        // What the pen has written stays in the notebook while the story leaves it.
        lines: Infinity,
      };
  }
}

function shot(
  thing: Point,
  [right, up, front]: Point,
  yaw: number,
  pitch: number,
  distance: number,
  left: number,
  top: number,
  ofHeight: number,
  ofWidth: number,
): ShotPlan {
  const point: Point = [thing[0] + right, thing[1] + up, thing[2] + front];
  return { point, yaw, pitch, distance, left, top, ofHeight, ofWidth };
}

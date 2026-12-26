import { Mesh, Quaternion, Vector3, type ShaderMaterial, type Texture } from "three";

import { clamp, land, mix, smooth } from "@/lib/animation/math";
import type { StoryEngine } from "@/lib/story/engine";
import { DESK_TOP } from "@/lib/story/script";

import { grow, standAt, type Actor } from "./actor";
import type { DeskAssets } from "./assets";
import { writing, type Pen } from "./ink";
import { inkMaterial } from "./materials";

/** The colours of the pen, and of the lines that are printed on the paper. */
const TEXT = "#3a2229";
const DRAWING = "#8f2b44";
const RULE = "rgb(143 43 68 / 0.2)";

/** The rows of the two pages. The first row of the left one is the heading. */
const ROWS = 3;
/** The size of a page, and how far the writing is away from its sides, in units of the scene. */
const PAGE = { width: 0.4, depth: 0.56 };
const MARGIN = 0.045;
/** The pen stops this far behind the last letter of a row. */
const BEHIND = 0.012;
/** The pixels of the picture of a page. */
const SHEET = { width: 1024, height: 1434 };

/** On the way to the first line: when the pen is taken up, and when it gets to the paper. */
const TAKEN_UP = 0.42;
const ON_PAPER = 0.64;

/** How the pen is held while it writes: from its tip up to the hand of the visitor. */
const HELD = new Quaternion().setFromUnitVectors(
  new Vector3(0, 0, -1),
  new Vector3(0.42, 0.62, 0.66).normalize(),
);

/**
 * The open notebook. Its pages are empty, and the pen writes one line for every step of the
 * approach. What is written stays, also when the pen lies on the desk again.
 */
export function createNotebook({ part, light }: DeskAssets): Actor {
  const pages = [part("PageLeft"), part("PageRight")];
  const pen = part("Pen");
  const lined = inkMaterial(paper());
  for (const page of pages) {
    const written = page.children[0] as Mesh;
    const lines = written.clone();
    lines.material = lined;
    page.add(lines);
    written.renderOrder = lines.renderOrder + 1;
  }

  const object = standAt([1.62, DESK_TOP, 0.74], part("Notebook"), ...pages, pen);

  const lying = { place: pen.position.clone(), turn: pen.quaternion.clone() };
  const page = pages[0];
  let titles: string[] = [];
  let sheets: ShaderMaterial[] = [];
  /** Where the writing ends in each row, in units of the scene. */
  let ends: number[] = [];
  const tip = new Vector3();
  const slant = new Quaternion();

  return {
    object,
    update(story: StoryEngine) {
      const amount = story.value((cue) => cue.notebook);
      // It is dark under the notebook, so the light waits until the notebook covers that place.
      light.things.value.z = smooth(amount, 0.5, 0.95);
      grow(object, land(amount, 0.2, 0.9));
      if (!object.visible) return;

      const steps = story.cues.filter(({ beat }) => beat === "approach").map(({ subject }) => subject);
      if (sheets.length === 0 || steps.join() !== titles.join()) {
        titles = steps;
        ends = [];
        sheets = pages.map((written, side) => {
          const material = inkMaterial(sheet(titles, side, ends));
          material.uniforms.uRows.value = ROWS;
          (written.children[0] as Mesh).material = material;
          return material;
        });
      }

      const lines = story.value((cue) => Math.min(cue.lines, titles.length));
      const isFirst = lines < 1;
      // The heading and the first line are written one after the other, once the pen is there.
      const rows = isFirst ? 2 * clamp((lines - ON_PAPER) / (1 - ON_PAPER), 0, 1) : lines + 1;
      const row = clamp(Math.ceil(rows) - 1, 0, 2 * ROWS - 1);
      const share = clamp(rows - row, 0, 1);
      const side = row < ROWS ? 0 : 1;
      const x = mix(MARGIN, ends[row] + BEHIND, share);

      // There is ink only where the tip of the pen has been.
      const inked = share === 0 || share === 1 ? share : (0.98 * x) / PAGE.width;
      sheets[0].uniforms.uWritten.value = row + inked;
      sheets[1].uniforms.uWritten.value = row + inked - ROWS;

      // The pen is taken up when this part begins, and put down again at its end.
      const inHand = isFirst
        ? smooth(lines, TAKEN_UP, ON_PAPER)
        : smooth(story.inBeat("approach"), 0.35, 1);
      tip.set(
        side === 0 ? x - PAGE.width : x,
        // The pages bulge towards the middle of the notebook.
        0.012 + 0.026 * (1 - Math.abs((side === 0 ? PAGE.width - x : x) / PAGE.width)) ** 1.4,
        ((row % ROWS) + 0.62) * (PAGE.depth / ROWS) - PAGE.depth / 2 + Math.sin(share * 46) * 0.012,
      );
      tip.applyQuaternion(page.quaternion).add(page.position);
      // Between two lines it waits a little above the paper.
      tip.y += 0.02 * smooth(share, 0.96, 1) + 0.0015 * Math.sin(story.time * 2);

      pen.position.lerpVectors(lying.place, tip, inHand);
      pen.position.y += Math.sin(Math.PI * inHand) * 0.16;
      slant.copy(HELD);
      pen.quaternion.slerpQuaternions(lying.turn, slant, inHand);
    },
  };
}

/**
 * What the pen writes on one page: every row has a small drawing and a title. The place where
 * each of them ends goes into the list of all rows.
 */
function sheet(titles: string[], side: number, ends: number[]): Texture {
  const texture = writing(SHEET.width, SHEET.height, (pen) => {
    const { context, width, height, write } = pen;
    const rowHeight = height / ROWS;
    const unit = width / PAGE.width;
    const left = MARGIN * unit;

    for (let row = 0; row < ROWS; row += 1) {
      const number = side * ROWS + row;
      const middle = (row + 0.5) * rowHeight;
      if (number === 0) {
        const long = write("How I build", left, middle - 40, {
          font: "display",
          size: 150,
          colour: DRAWING,
          most: width - 2 * left,
        });
        wave(context, DRAWING, left, middle + 70, width * 0.62);
        ends[number] = (left + Math.max(long, width * 0.62)) / unit;
        continue;
      }
      const title = titles[number - 1];
      if (!title) continue;
      SKETCHES[(number - 1) % SKETCHES.length](pen, left + 90, middle, DRAWING);
      const long = write(title, left + 235, middle + 8, {
        font: "display",
        size: 128,
        colour: TEXT,
        most: width - left * 1.6 - 235,
      });
      ends[number] = (left + 235 + long) / unit;
    }
  });
  // On the pages the picture starts at the far end.
  texture.flipY = false;
  return texture;
}

/** The paper itself, with nothing on it but its printed lines. */
function paper(): Texture {
  const texture = writing(SHEET.width, SHEET.height, ({ context, width, height }) => {
    const gap = height / (ROWS * 5);
    stroke(context, RULE, 3, () => {
      for (let y = gap * 1.6; y < height - gap * 0.4; y += gap) {
        context.moveTo(28, y);
        context.lineTo(width - 28, y);
      }
    });
  });
  // As in sheet().
  texture.flipY = false;
  return texture;
}

function wave(
  context: CanvasRenderingContext2D,
  colour: string,
  x: number,
  y: number,
  length: number,
): void {
  stroke(context, colour, 9, () => {
    context.moveTo(x, y);
    for (let at = 0; at <= length; at += 12) context.lineTo(x + at, y + Math.sin(at / 34) * 7);
  });
}

type Sketch = (pen: Pen, x: number, y: number, colour: string) => void;

/** Understand, design, implement, validate, deliver. */
const SKETCHES: readonly Sketch[] = [
  // Somebody asks, and somebody listens.
  ({ context, write }, x, y, colour) => {
    stroke(context, colour, 10, () => {
      context.ellipse(x, y - 8, 76, 60, 0.05, 0.75 * Math.PI, 2.62 * Math.PI);
      context.lineTo(x - 66, y + 78);
      context.closePath();
    });
    write("?", x, y - 4, { font: "display", size: 92, colour, align: "center" });
  },
  // Boxes and the lines between them.
  ({ context }, x, y, colour) => {
    stroke(context, colour, 10, () => {
      context.roundRect(x - 78, y - 66, 62, 48, 8);
      context.roundRect(x + 14, y - 66, 62, 48, 8);
      context.roundRect(x - 32, y + 22, 62, 48, 8);
      context.moveTo(x - 46, y - 16);
      context.lineTo(x - 14, y + 20);
      context.moveTo(x + 44, y - 16);
      context.lineTo(x + 14, y + 20);
    });
  },
  ({ write }, x, y, colour) => write("{ }", x, y - 2, { font: "mono", size: 118, colour, align: "center" }),
  ({ context }, x, y, colour) => {
    stroke(context, colour, 10, () => context.roundRect(x - 62, y - 62, 124, 124, 16));
    stroke(context, colour, 14, () => {
      context.moveTo(x - 32, y + 2);
      context.lineTo(x - 6, y + 30);
      context.lineTo(x + 54, y - 58);
    });
  },
  // A paper plane.
  ({ context }, x, y, colour) => {
    stroke(context, colour, 10, () => {
      context.moveTo(x - 80, y - 4);
      context.lineTo(x + 78, y - 62);
      context.lineTo(x + 14, y + 66);
      context.lineTo(x - 16, y + 18);
      context.closePath();
      context.moveTo(x - 16, y + 18);
      context.lineTo(x + 78, y - 62);
    });
  },
];

function stroke(context: CanvasRenderingContext2D, colour: string, width: number, draw: () => void): void {
  context.strokeStyle = colour;
  context.lineWidth = width;
  context.beginPath();
  draw();
  context.stroke();
}

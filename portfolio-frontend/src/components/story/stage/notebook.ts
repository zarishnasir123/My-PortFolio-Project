import { Mesh, Quaternion, Vector3, type ShaderMaterial, type Texture } from "three";

import { clamp, land, smooth } from "@/lib/animation/math";
import type { StoryEngine } from "@/lib/story/engine";
import { DESK_TOP } from "@/lib/story/script";

import { grow, standAt, type Actor } from "./actor";
import type { DeskAssets } from "./assets";
import { writing, type Pen } from "./ink";
import { inkMaterial } from "./materials";

/** The colours of a page: with the pen, and before that with a pencil. */
interface Colours {
  text: string;
  drawing: string;
}
const PEN: Colours = { text: "#3a2229", drawing: "#8f2b44" };
const PENCIL: Colours = { text: "rgb(96 70 66 / 0.45)", drawing: "rgb(96 70 66 / 0.45)" };
const RULE = "rgb(143 43 68 / 0.2)";

/** The rows of the two pages. The first row of the left one is the heading. */
const ROWS = 3;
/** The size of a page, and how far the writing is away from its sides, in units of the scene. */
const PAGE = { width: 0.4, depth: 0.56 };
const MARGIN = 0.045;

/** How the pen is held while it writes: from its tip up to the hand of the visitor. */
const HELD = new Quaternion().setFromUnitVectors(
  new Vector3(0, 0, -1),
  new Vector3(0.42, 0.62, 0.66).normalize(),
);

/**
 * The open notebook. The plan is there from the beginning, in pencil. The pen goes over one
 * line for every step of the approach.
 */
export function createNotebook({ part, light }: DeskAssets): Actor {
  const pages = [part("PageLeft"), part("PageRight")];
  const pen = part("Pen");
  const plans = pages.map((page) => {
    const written = page.children[0] as Mesh;
    const plan = written.clone();
    page.add(plan);
    written.renderOrder = plan.renderOrder + 1;
    return plan;
  });

  const object = standAt([1.62, DESK_TOP, 0.74], part("Notebook"), ...pages, pen);

  const lying = { place: pen.position.clone(), turn: pen.quaternion.clone() };
  const page = pages[0];
  let titles: string[] = [];
  let sheets: ShaderMaterial[] = [];
  const tip = new Vector3();
  const slant = new Quaternion();

  return {
    object,
    update(story: StoryEngine) {
      const amount = story.value((cue) => cue.notebook);
      light.things.value.z = amount;
      grow(object, land(amount, 0.2, 0.9));
      if (!object.visible) return;

      const steps = story.cues.filter(({ beat }) => beat === "approach").map(({ subject }) => subject);
      if (sheets.length === 0 || steps.join() !== titles.join()) {
        titles = steps;
        sheets = pages.map((written, side) => {
          plans[side].material = inkMaterial(sheet(titles, side, PENCIL));
          const material = inkMaterial(sheet(titles, side, PEN));
          material.uniforms.uRows.value = ROWS;
          (written.children[0] as Mesh).material = material;
          return material;
        });
      }

      const lines = story.value((cue) => Math.min(cue.lines, titles.length));
      // The heading is written together with the first line.
      const rows = lines + Math.min(1, lines * 2);
      sheets[0].uniforms.uWritten.value = rows;
      sheets[1].uniforms.uWritten.value = rows - ROWS;

      // The pen is taken up when this part begins, and put down again at its end.
      const inHand = smooth(story.inBeat("approach"), 0.35, 1);
      const row = clamp(Math.ceil(rows) - 1, 0, 2 * ROWS - 1);
      const share = clamp(rows - row, 0, 1);
      const side = row < ROWS ? 0 : 1;
      const x = MARGIN + share * (PAGE.width - 2 * MARGIN);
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

/** One page: every row has a small drawing and a title. In pencil it also has its lines. */
function sheet(titles: string[], side: number, colours: Colours): Texture {
  const texture = writing(1024, 1434, (pen) => {
    const { context, width, height, write } = pen;
    const rowHeight = height / ROWS;
    const left = (MARGIN / PAGE.width) * width;
    if (colours === PENCIL) rule(context, width, height);

    for (let row = 0; row < ROWS; row += 1) {
      const number = side * ROWS + row;
      const middle = (row + 0.5) * rowHeight;
      if (number === 0) {
        const colour = colours.drawing;
        write("How I build", left, middle - 40, { font: "display", size: 150, colour, most: width - 2 * left });
        wave(context, colour, left, middle + 70, width * 0.62);
        continue;
      }
      const title = titles[number - 1];
      if (!title) continue;
      SKETCHES[(number - 1) % SKETCHES.length](pen, left + 90, middle, colours.drawing);
      write(title, left + 235, middle + 8, {
        font: "display",
        size: 128,
        colour: colours.text,
        most: width - left * 1.6 - 235,
      });
    }
  });
  // On the pages the picture starts at the far end.
  texture.flipY = false;
  return texture;
}

/** The printed lines of the paper. */
function rule(context: CanvasRenderingContext2D, width: number, height: number): void {
  const gap = height / (ROWS * 5);
  stroke(context, RULE, 3, () => {
    for (let y = gap * 1.6; y < height - gap * 0.4; y += gap) {
      context.moveTo(28, y);
      context.lineTo(width - 28, y);
    }
  });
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

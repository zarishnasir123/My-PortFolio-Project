import { Group, Mesh, PlaneGeometry, Texture, Vector3, type Object3D, type ShaderMaterial } from "three";

import { clamp, mix, smooth } from "@/lib/animation/math";
import type { StoryEngine } from "@/lib/story/engine";
import { DESK_TOP } from "@/lib/story/script";

import { SoftShadow, type Actor } from "./actor";
import type { DeskAssets } from "./assets";
import { writing, type Pen } from "./ink";
import { inkMaterial, type StageLight } from "./materials";

/** The books from the lowest to the highest: their size in the 3D file, and the colour of the writing. */
const BOOKS = [
  { width: 0.6, height: 0.088, depth: 0.42, ink: "#f6e6d3" },
  { width: 0.55, height: 0.066, depth: 0.4, ink: "#7a2439" },
  { width: 0.57, height: 0.078, depth: 0.38, ink: "#f1e6cf" },
  { width: 0.5, height: 0.072, depth: 0.37, ink: "#5e1b2d" },
  { width: 0.53, height: 0.064, depth: 0.35, ink: "#4f1a26" },
  { width: 0.46, height: 0.056, depth: 0.34, ink: "#f6e6d3" },
];
const COVER = 0.0065;
const CAP = { width: 0.36, depth: 0.36 };

/** Where the pieces come from, above the desk and beside their place, in units of the scene. */
const START = { up: 1.3, right: 0.5, front: 0.14 };
/** How they are turned there, in radians: the cover looks at the visitor. */
const TURN = { pitch: 1.05, yaw: 0.6, roll: -0.42 };
/** One edge of a book lands first, and then the rest of it: at this angle. */
const EDGE = -0.085;

/** How long a book falls, slaps down and comes to rest, in seconds. */
const FALL = 0.62;
const SLAP = 0.11;
const REST = 0.16;
const LANDED = FALL + SLAP + REST;

/** A piece falls as soon as this much of its step is there, and leaves a little later on the way back. */
const COMES = 0.6;
const LEAVES = 0.45;
/** When several have to come, the next one follows after this time. */
const FOLLOWS = 0.42;

/** The pile of books: one for every step of the journey, and a cap on top at its end. */
export function createBooks(assets: DeskAssets): Actor {
  const { part, light } = assets;

  const nothing = inkMaterial(new Texture());
  const books = BOOKS.map(({ width, height, depth, ink }, index) => {
    const spine = part(`Spine_${index + 1}`);
    const book = part(`Book_${index + 1}`);
    const cover = new Mesh(new PlaneGeometry(width - 0.07, depth - 0.06), nothing);
    cover.position.y = height + 0.0006;
    cover.rotation.x = -Math.PI / 2;
    // The paper between the covers is not one block, but many pages.
    const lines = inkMaterial(manyPages(height));
    const sides = [-1, 1].map((side) => {
      const edge = new Mesh(new PlaneGeometry(depth - 0.03, height - 2 * COVER), lines);
      edge.position.set(side * (width / 2 - 0.0086), height / 2, -0.008);
      edge.rotation.y = (side * Math.PI) / 2;
      return edge;
    });
    book.add(cover, ...sides);
    return { piece: new Piece([book, spine], light, width, depth), spine, cover, ink, width, depth };
  });
  const cap = new Piece([part("Cap")], light, CAP.width, CAP.depth);
  const pieces = [...books.map(({ piece }) => piece), cap];

  const object = new Group();
  object.add(...pieces.flatMap(({ object: piece, shadow }) => [piece, shadow.object]));
  let titles: string[] = [];

  return {
    object,
    update(story: StoryEngine) {
      // Everywhere else the pile would only be in the way.
      const { before, after } = story.between;
      const wasThere = object.visible;
      object.visible = before.beat === "journey" || after.beat === "journey";
      if (!object.visible) return;

      // The titles are the ones of the steps on the page.
      const steps = story.cues.filter(({ beat }) => beat === "journey").map(({ subject }) => subject);
      if (steps.join() !== titles.join()) {
        titles = steps;
        books.forEach(({ spine, cover, ink, width, depth }, index) => {
          const title = titles[index] ?? "";
          surfaceOf(spine).material = inkMaterial(onSpine(title, ink));
          cover.material = inkMaterial(onCover(title, ink, width / depth));
        });
      }

      const count = story.value((cue) => Math.min(cue.books, pieces.length));
      const due = pieces.filter((piece, index) => count > index + (piece.isDue ? LEAVES : COMES)).length;
      const missing = pieces.filter(({ time }, index) => (index < due ? time < LANDED : time > 0)).length;
      const pace = 1 + 0.45 * Math.max(0, missing - 1);

      pieces.forEach((piece, index) => {
        piece.isDue = index < due;
        if (story.isCut || !wasThere) {
          piece.time = piece.isDue ? LANDED : 0;
        } else if (piece.isDue) {
          const isNext = index === 0 || pieces[index - 1].time >= FOLLOWS;
          if (isNext) piece.time = Math.min(LANDED, piece.time + story.step * pace);
        } else {
          // On the way back they leave from the top, and faster.
          const isNext = index === pieces.length - 1 || pieces[index + 1].time <= LANDED - FOLLOWS;
          if (isNext) piece.time = Math.max(0, piece.time - story.step * 1.5 * pace);
        }
        piece.place();
      });
    },
  };
}

/** One book, or the cap: where it is while it comes, and its shadow on whatever is below it. */
class Piece {
  readonly object = new Group();
  readonly shadow: SoftShadow;
  /** Seconds since it has set off. */
  time = 0;
  /** Whether it belongs on the pile at this moment. */
  isDue = false;
  private readonly rest: Vector3;
  private readonly isLowest: boolean;
  private readonly width: number;
  private readonly depth: number;

  constructor(parts: Object3D[], light: StageLight, width: number, depth: number) {
    // The parts know their place on the pile. The group turns around it.
    this.rest = parts[0].position.clone();
    for (const part of parts) {
      part.position.sub(this.rest);
      this.object.add(part);
    }
    this.width = width;
    this.depth = depth;
    // On the pile it is a little smaller than the piece, so that it stays on the one below. On
    // the desk it falls away from the lamp.
    this.isLowest = this.rest.y < DESK_TOP + 0.01;
    this.shadow = this.isLowest
      ? new SoftShadow(light, width * 1.02, depth * 1.02, 0.09)
      : new SoftShadow(light, width * 0.8, depth * 0.8, 0.05);
  }

  place(): void {
    const { object, rest, time, width, depth } = this;
    object.visible = time > 0;
    const fallen = clamp(time / FALL, 0, 1);
    if (time > 0) {
      const pitch = TURN.pitch * (1 - fallen ** 1.6);
      const yaw = TURN.yaw * (1 - fallen) ** 1.4;
      const roll = time < FALL ? mix(TURN.roll, EDGE, fallen) : slap(time - FALL);
      // As every falling thing it gets faster and faster. Its lowest edge never goes through the pile.
      const lowest = (Math.sin(Math.abs(roll)) * width) / 2 + (Math.sin(pitch) * depth) / 2;
      const up = Math.max((START.up + DESK_TOP - rest.y) * (1 - fallen * fallen), lowest);

      object.position.set(
        rest.x + START.right * (1 - fallen) ** 1.2,
        rest.y + up,
        rest.z + START.front * (1 - fallen),
      );
      object.rotation.set(pitch, yaw, roll, "YXZ");
    }
    // The closer it is, the darker its shadow. Once it lies on the pile, nobody sees it any more.
    const strength = this.isLowest || time < LANDED ? 0.62 * smooth(fallen, 0.35, 1) : 0;
    this.shadow.cast(rest.x - (this.isLowest ? 0.025 : 0), rest.y + 0.001, rest.z, 0, strength);
  }
}

/** The angle of a book from the moment when its first edge is down. */
function slap(time: number): number {
  if (time < SLAP) return EDGE * (1 - (time / SLAP) ** 2);
  // Then it jumps up once more, hardly to be seen.
  return EDGE * 0.12 * Math.sin(Math.PI * clamp((time - SLAP) / REST, 0, 1));
}

function surfaceOf(object: { children: unknown[] }): Mesh<never, ShaderMaterial> {
  return object.children[0] as Mesh<never, ShaderMaterial>;
}

function onSpine(title: string, colour: string): Texture {
  return writing(1024, 144, ({ write, width, height }) => {
    write(title, width / 2, height * 0.52, {
      font: "display",
      size: 88,
      colour,
      align: "center",
      most: width * 0.94,
    });
  });
}

/** The front of a book: a frame, the title in one or two lines, and a small ornament. */
function onCover(title: string, colour: string, shape: number): Texture {
  return writing(1024, Math.round(1024 / shape), (pen) => {
    const { context, write, width, height } = pen;
    context.strokeStyle = colour;
    context.fillStyle = colour;
    context.globalAlpha = 0.85;
    context.lineWidth = 7;
    context.strokeRect(6, 6, width - 12, height - 12);
    context.lineWidth = 3;
    context.strokeRect(26, 26, width - 52, height - 52);
    context.globalAlpha = 1;

    const lines = inLines(title);
    const size = lines.length > 1 ? 150 : 170;
    lines.forEach((line, index) => {
      write(line, width / 2, height * 0.44 + (index - (lines.length - 1) / 2) * size * 1.06, {
        font: "display",
        size,
        colour,
        align: "center",
        most: width * 0.84,
      });
    });
    ornament(pen, width / 2, height * 0.83);
  });
}

function ornament({ context, width }: Pen, x: number, y: number): void {
  const half = width * 0.13;
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(x - half, y);
  context.lineTo(x - 24, y);
  context.moveTo(x + 24, y);
  context.lineTo(x + half, y);
  context.stroke();
  context.beginPath();
  context.moveTo(x, y - 12);
  context.lineTo(x + 12, y);
  context.lineTo(x, y + 12);
  context.lineTo(x - 12, y);
  context.fill();
}

/** A long title takes two lines that are about equally long. */
function inLines(title: string): string[] {
  const words = title.split(" ");
  if (title.length < 13 || words.length < 2) return [title];
  const cuts = words.slice(1).map((_, index) => [words.slice(0, index + 1), words.slice(index + 1)]);
  const lengths = cuts.map((halves) => Math.max(...halves.map((half) => half.join(" ").length)));
  return cuts[lengths.indexOf(Math.min(...lengths))].map((half) => half.join(" "));
}

/** The edges of many thin pages, not all of them equally far in. */
function manyPages(height: number): Texture {
  return writing(256, 128, ({ context, width, height: pixels }) => {
    const pages = Math.round(height * 260);
    for (let page = 1; page < pages; page += 1) {
      const y = (page / pages) * pixels;
      context.strokeStyle = `rgb(120 84 58 / ${0.16 + 0.2 * Math.abs(Math.sin(page * 12.9))})`;
      context.lineWidth = 1.6;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y + Math.sin(page * 7.3) * 1.2);
      context.stroke();
    }
  });
}

import { Group, type Mesh, type Object3D, type ShaderMaterial, type Texture } from "three";

import { clamp, land, mix, smooth } from "@/lib/animation/math";
import type { StoryEngine } from "@/lib/story/engine";
import { Path } from "@/lib/story/path";
import type { LayerId } from "@/lib/story/script";

import { grow, isThere, SoftShadow, type Actor } from "./actor";
import type { AssetPack } from "./assets";
import { Beads } from "./beads";
import { writing } from "./ink";
import type { Laptop } from "./laptop";
import { inkMaterial, type StageLight } from "./materials";
import { FROM_LAPTOP, onLaptop } from "./world";

/** One layer inside the laptop. The keys are not in it but on it. */
interface Layer {
  id: Exclude<LayerId, "keys">;
  object: Group;
  /** How much room it needs up to its highest part. */
  height: number;
  /** Lets it work. "On" is 1 while the visitor reads about it. */
  play(story: StoryEngine, on: number): void;
}

/** The air above every layer, and how much more the one gets that the visitor reads about. */
const AIR = 0.045;
const ROOM = 0.13;
/** How far that one comes out towards the visitor. */
const SLIDE = 0.1;

/** The top of the plate that everything on a layer stands on. */
const FLOOR = 0.0123;

/**
 * The inside of the laptop: one layer for each group of skills. The languages are keys that
 * jump out of the keyboard. For everything else the laptop opens up.
 */
export function createLayers(pack: AssetPack, laptop: Laptop, light: StageLight): Actor {
  const layers = [
    backend(pack),
    database(pack),
    messaging(pack),
    testing(pack),
    gears(pack),
  ];
  const stack = new Group();
  stack.position.copy(FROM_LAPTOP);
  stack.add(...layers.map(({ object }) => object));

  const keys = createKeys(pack, laptop, light);

  return {
    object: stack,
    update(story) {
      keys.update(story);

      const open = smooth(story.value(({ layer }) => (layer && layer !== "keys" ? 1 : 0)));
      if (!isThere(stack, open)) {
        laptop.lift = 0;
        return;
      }

      // From the bottom to the top. The gears always lie at the bottom of the laptop, and the
      // others in the order of the page.
      const order = story.cues.map(({ layer }) => layer);
      const depth = ({ id }: Layer) => (id === "gears" ? Infinity : order.indexOf(id));
      let top = 0;
      for (const layer of layers.toSorted((a, b) => (depth(a) < depth(b) ? 1 : -1))) {
        if (!isThere(layer.object, depth(layer) < 0 ? 0 : 1)) continue;
        const on = smooth(story.value((cue) => (cue.layer === layer.id ? 1 : 0)));
        layer.object.position.set(0, top, on * SLIDE);
        layer.play(story, on);
        top += layer.height + AIR + ROOM * on;
      }
      // While it opens, all layers are flat at first and find room below the keyboard.
      stack.scale.y = Math.max(0.01, open);
      laptop.lift = top * open;
    },
  };
}

/** Puts a part of the 3D file and what moves on it into a group of its own. */
function layerOf(part: Object3D, ...others: Object3D[]): Group {
  const object = new Group();
  part.position.set(0, 0, 0);
  object.add(part, ...others);
  return object;
}

/** Requests run along the golden lines into the processor, and answers out of it. */
function backend(pack: AssetPack): Layer {
  // The lines leave the processor side by side and spread out, like in the 3D file.
  const line = (number: number, side: 1 | -1): Path => {
    const near = (number - 5) * 0.0115;
    const far = near * 3.1;
    const bend = 0.112 + 0.0085 * Math.abs(number - 5);
    const place = (x: number, z: number) => [side * x, side * z] as const;
    return new Path([
      place(0.076, near),
      place(bend, near),
      place(bend + Math.abs(far - near) * 0.9, far),
      place(0.28, far),
    ]);
  };
  const ways = [1, 4, 6, 9].flatMap((number, index) => [
    { path: line(number, -1), start: index / 4, isAnswer: false },
    { path: line(10 - number, 1), start: index / 4 + 0.5, isAnswer: true },
  ]);
  const dots = new Beads(ways.length, 0.0068);
  ways.forEach(({ isAnswer }, index) => dots.paint(index, isAnswer ? "#f6c34f" : "#fff3dc"));

  return {
    id: "backend",
    object: layerOf(pack.part("Floor_Backend"), dots.object),
    height: 0.042,
    play({ time }) {
      ways.forEach(({ path, start, isAnswer }, index) => {
        const lap = (time / 2.6 + start) % 1;
        const share = clamp(lap / 0.55, 0, 1);
        const { x, z } = path.at(isAnswer ? share : 1 - share);
        dots.put(index, x, FLOOR + 0.0045, z, comesAndGoes(share));
      });
    },
  };
}

/** Rows run along the two golden lines and into the three drums. */
function database(pack: AssetPack): Layer {
  const ways = [-0.212, 0, 0.212].flatMap((x, index) =>
    [-0.15, 0.15].map((z, side) => ({
      path: new Path([[-0.3, z], [x, z], [x, z * 0.56]], 0.02),
      start: index / 3 + side / 2,
    })),
  );
  const rows = new Beads(ways.length * 2, 0.0072);
  for (let index = 0; index < ways.length * 2; index += 1) rows.paint(index, index % 2 ? "#ffe9b8" : "#f6c34f");

  return {
    id: "database",
    object: layerOf(pack.part("Floor_Database"), rows.object),
    height: 0.096,
    play({ time }) {
      ways.forEach(({ path, start }, way) => {
        for (const second of [0, 1]) {
          const share = (time / 2.8 + start + second / 2) % 1;
          const { x, z } = path.at(share);
          rows.put(way * 2 + second, x, FLOOR + 0.0045, z, comesAndGoes(share));
        }
      });
    },
  };
}

/** Messages roll along their four lanes, in the order in which they came. */
function messaging(pack: AssetPack): Layer {
  const lanes = ["#f0a93a", "#d9788c", "#58b3a8", "#f3e4cb"];
  const inLane = 5;
  const messages = new Beads(lanes.length * inLane, 0.0165);
  lanes.forEach((colour, lane) => {
    for (let index = 0; index < inLane; index += 1) messages.paint(lane * inLane + index, colour);
  });

  return {
    id: "messaging",
    object: layerOf(pack.part("Floor_Messaging"), messages.object),
    height: 0.044,
    play({ time }) {
      lanes.forEach((_, lane) => {
        const seconds = 4.2 + ((lane * 7) % 4) * 0.45;
        for (let index = 0; index < inLane; index += 1) {
          const share = (time / seconds + index / inLane + lane * 0.13) % 1;
          messages.put(
            lane * inLane + index,
            mix(-0.272, 0.272, share),
            FLOOR + 0.019,
            (lane - 1.5) * 0.098,
            comesAndGoes(share, 0.06),
          );
        }
      });
    },
  };
}

const COLUMNS = 14;
const ROWS = 8;
/** The test that fails at first. It is fixed and passes in the end. */
const BROKEN = 61;
const RUN_SECONDS = 2.6;
const GREEN = "#5fbf7a";
const RED = "#d9405b";

/** A run of tests: one lamp after the other gets green. One is red until it has been fixed. */
function testing(pack: AssetPack): Layer {
  const count = COLUMNS * ROWS;
  const lamps = new Beads(count, 0.0135);
  let now = 0;

  return {
    id: "testing",
    object: layerOf(pack.part("Floor_Testing"), lamps.object),
    height: 0.024,
    play(story, on) {
      // The run begins when the visitor gets here, and again after a while.
      now = on > 0.4 ? (now + story.step) % (RUN_SECONDS + 5.5) : 0;
      const isFixed = now > RUN_SECONDS + 1.5;
      for (let index = 0; index < count; index += 1) {
        const from = (index / count) * RUN_SECONDS;
        const isBroken = index === BROKEN && !isFixed;
        const repair = index === BROKEN ? land(now, RUN_SECONDS + 1.5, RUN_SECONDS + 2) : 1;
        const size = isBroken ? 1 + 0.18 * Math.sin(now * 9) : repair;
        lamps.paint(index, isBroken ? RED : GREEN);
        lamps.put(
          index,
          ((index % COLUMNS) - (COLUMNS - 1) / 2) * 0.0455,
          FLOOR + 0.0005,
          (Math.floor(index / COLUMNS) - (ROWS - 1) / 2) * 0.049,
          land(now, from, from + 0.35) * size,
        );
      }
    },
  };
}

/** The teeth of the three wheels. They fit into each other, so each one turns the next. */
const TEETH = [16, 12, 14];

function gears(pack: AssetPack): Layer {
  const wheels = TEETH.map((_, index) => {
    const wheel = pack.part(`Gear_${index + 1}`);
    wheel.position.sub(FROM_LAPTOP);
    return wheel;
  });

  return {
    id: "gears",
    object: layerOf(pack.part("Base"), ...wheels),
    height: 0.045,
    play({ time }) {
      wheels.forEach((wheel, index) => {
        const direction = index % 2 === 0 ? 1 : -1;
        wheel.rotation.y = (direction * time * 0.5 * TEETH[0]) / TEETH[index];
      });
    },
  };
}

/** What stands on the three keys, and the colour of the letters on each. */
const KEYS = [
  { colour: "#fbe9d8", fallback: "{ }" },
  { colour: "#7a2439", fallback: "( )" },
  { colour: "#f3f0dd", fallback: "[ ]" },
];
/** The height of the keyboard. The keys come out of it. */
const KEYBOARD = 0.0205;

function createKeys(pack: AssetPack, laptop: Laptop, light: StageLight) {
  const keys = KEYS.map(({ colour, fallback }, index) => {
    const key = onLaptop(pack.part(`Key_${index + 1}`));
    const letters = pack.part(`Letters_${index + 1}`);
    letters.position.set(0, 0, 0);
    const object = new Group();
    object.position.copy(key.position);
    key.position.set(0, 0, 0);
    object.add(key, letters);

    const shadow = new SoftShadow(light, 0.1, 0.1, 0.035);
    // The laptop is on the stage already, so they stay hidden until the story gets to them.
    object.visible = false;
    shadow.object.visible = false;
    laptop.keyboard.add(object, shadow.object);
    return {
      object,
      shadow,
      colour,
      fallback,
      place: object.position.clone(),
      surface: letters.children[0] as Mesh<never, ShaderMaterial>,
    };
  });
  let languages = "";

  return {
    update(story: StoryEngine) {
      const amount = story.value(({ layer }) => (layer === "keys" ? 1 : 0));
      const details = story.cues.find(({ layer }) => layer === "keys")?.details ?? [];
      if (details.length > 0 && details.join() !== languages) {
        languages = details.join();
        keys.forEach(({ surface, colour, fallback }, index) => {
          surface.material = inkMaterial(cap(shortName(details[index]) ?? fallback, colour));
        });
      }

      keys.forEach(({ object, shadow, place }, index) => {
        const up = land(amount, 0.2 + index * 0.13, 0.74 + index * 0.13);
        const bob = Math.sin(story.time * 1.5 + index * 1.9);
        object.position.set(place.x, mix(KEYBOARD - 0.04, place.y + bob * 0.006, up), place.z);
        object.rotation.set(0.1 + bob * 0.02, Math.sin(story.time * 0.9 + index * 2.4) * 0.07 + (1 - up) * 1.4, 0);
        grow(object, clamp(up, 0, 1.2));
        shadow.cast(place.x, KEYBOARD + 0.001, place.z - 0.01, 0, 0.5 * clamp(up, 0, 1));
      });
    },
  };
}

/** What stands on the key of a language: Py, JS, SQL. */
function shortName(name: string | undefined): string | undefined {
  if (!name || name.length <= 4) return name;
  const capitals = name.replace(/[^A-Z]/g, "");
  return capitals.length > 1 ? capitals : name.slice(0, 2);
}

function cap(letters: string, colour: string): Texture {
  return writing(256, 256, ({ write, width, height }) => {
    write(letters, width / 2, height * 0.53, {
      font: "display",
      size: 150,
      colour,
      align: "center",
      most: width * 0.92,
    });
  });
}

/** The size of something that comes out of nothing at the start of a way and goes at its end. */
function comesAndGoes(share: number, edge = 0.1): number {
  return smooth(share, 0, edge) * (1 - smooth(share, 1 - edge, 1));
}

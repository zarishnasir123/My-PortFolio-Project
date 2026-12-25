import { Group, Vector3, type IUniform, type Mesh, type Object3D } from "three";

import { clamp, smooth } from "@/lib/animation/math";
import type { StoryEngine } from "@/lib/story/engine";
import { DESK_TOP, type WorldId } from "@/lib/story/script";
import { runningRequest } from "@/lib/story/signals";

import { grow, isThere, type Actor } from "./actor";
import type { AssetPack } from "./assets";
import type { Laptop } from "./laptop";

/** Where the parts of the 3D files are, seen from the laptop that stands in front of the visitor. */
export const FROM_LAPTOP = new Vector3(0, DESK_TOP + 0.0072, 0.66);
/** The top of the plate that a small world stands on, above the laptop. */
export const GROUND = 0.0305 + 0.0102;

export interface WorldPlan {
  id: WorldId;
  /** The name of its picture. */
  picture: string;
  /** The parts that never move: the plate, and what stands on it. */
  plate: string;
  scenery: string;
  /** Whether everything stands up at once, or one thing after the other. See Growth. */
  wave?: number;
  /** How long its story takes, in seconds. After that it starts anew. */
  length: number;
  /**
   * From when to when each step of the request takes. When a visitor presses the button of
   * the project, the world shows step after step instead of its loop.
   */
  steps: readonly (readonly [from: number, to: number])[];
  /** What moves. */
  actors: Object3D[];
  /** Puts everything that moves where it is at this moment of its story. */
  play(now: number, story: StoryEngine): void;
}

/** One of the small worlds on the keyboard. It grows out of it when its project is on. */
export function createWorld(pack: AssetPack, laptop: Laptop, plan: WorldPlan): Actor {
  const { id, wave = 0, length, steps, play } = plan;
  const amount: IUniform<number> = { value: 0 };
  const plate = onLaptop(pack.part(plan.plate));
  const scenery = onLaptop(pack.part(plan.scenery));
  const ground = new Vector3(0, FROM_LAPTOP.y + GROUND, FROM_LAPTOP.z);
  const material = pack.growing(plan.picture, { amount, ground, wave });
  scenery.traverse((object) => {
    if ((object as Mesh).isMesh) (object as Mesh).material = material;
  });

  const world = new Group();
  const card = new Group();
  const actors = new Group();
  card.add(plate, scenery);
  actors.add(...plan.actors);
  world.add(card, actors);
  world.visible = false;
  laptop.keyboard.add(world);

  let now = 0;
  let step = -1;

  return {
    object: [],
    update(story) {
      // One world goes before the next one comes, because they stand at the same place.
      const share = story.value((cue) => (cue.world === id ? 1 : 0));
      const isHere = clamp(share * 2 - 1, 0, 1);
      if (!isThere(world, isHere)) {
        now = 0;
        return;
      }
      // Like in a pop-up book: first there is a card, with everything lying flat on it, and
      // then it all stands up. The plate alone would be dark where something stands on it.
      const size = smooth(isHere, 0, 0.4);
      if (isThere(card, size)) card.scale.set(size, 1, size);
      amount.value = smooth(isHere, 0.25, 1);
      grow(actors, smooth(isHere, 0.7, 1));

      const running = runningRequest.get();
      if (running && running.project === story.cue?.subject) {
        const [from, to] = steps[Math.min(running.step, steps.length - 1)];
        if (running.step !== step) now = from;
        step = running.step;
        now = Math.min(to, now + story.step);
      } else {
        step = -1;
        now = (now + story.step) % length;
      }
      play(now, story);
    },
  };
}

/** Moves a part of the 3D file to where it is for the laptop. */
export function onLaptop(part: Object3D): Object3D {
  part.position.sub(FROM_LAPTOP);
  return part;
}

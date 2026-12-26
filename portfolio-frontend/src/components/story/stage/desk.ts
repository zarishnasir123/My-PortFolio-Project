import { Group, MathUtils, Mesh } from "three";

import { land, smooth } from "@/lib/animation/math";
import type { StoryEngine } from "@/lib/story/engine";
import { DESK_TOP } from "@/lib/story/script";

import { grow, isThere, standAt, type Actor } from "./actor";
import type { DeskAssets } from "./assets";
import { ORDER } from "./materials";

/** The desk with everything that simply stands on it, the clock and the lamp. */
export function createDesk({ part, light }: DeskAssets): Actor {
  const surface = [part("Desk"), part("Mat"), part("Thread")];
  for (const piece of surface) {
    piece.traverse((object) => {
      if (object instanceof Mesh) object.renderOrder = ORDER.desk;
    });
  }

  const hours = part("HourHand");
  const minutes = part("MinuteHand");
  const start = { hours: hours.quaternion.clone(), minutes: minutes.quaternion.clone() };
  const clock = standAt([-0.84, DESK_TOP, 0.13], part("Clock"), hours, minutes, part("ClockPin"));
  const mug = standAt([0.535, DESK_TOP, 0.5], part("Mug"));
  const plant = standAt([0.735, DESK_TOP, 0.235], part("Plant"));
  const lamp = standAt([1, DESK_TOP, 0.25], part("Lamp"), part("Bulb"));

  const object = new Group();
  object.add(...surface, clock, mug, plant, lamp);

  return {
    object,
    update(story: StoryEngine) {
      const { x, z, width, depth } = story.island;
      light.island.value.set(x, z, width, depth);

      // The clock never moves. When the laptop goes to her side, it stands in front of the
      // clock, and from then on the clock is not there any more.
      const left = story.value((cue) => cue.left);
      light.things.value.x = left;
      if (isThere(clock, left)) {
        // It shows the time of the visitor.
        const now = new Date();
        const hour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
        hours.quaternion.copy(start.hours);
        hours.rotateZ(-MathUtils.degToRad(hour * 30));
        minutes.quaternion.copy(start.minutes);
        minutes.rotateZ(-MathUtils.degToRad(hour * 360));
      }

      // The others do not all come at the same time.
      const right = story.value((cue) => cue.right);
      // Where they stand it is dark on the desk, so the light waits until they cover that.
      light.things.value.y = smooth(right, 0.55, 1);
      grow(mug, land(right, 0, 0.7));
      grow(plant, land(right, 0.15, 0.85));
      grow(lamp, land(right, 0.3, 1));
    },
  };
}

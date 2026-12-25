import { CatmullRomCurve3, Euler, Group, Matrix4, Quaternion, Vector3 } from "three";

import { clamp, land, mix, smooth } from "@/lib/animation/math";
import type { StoryEngine } from "@/lib/story/engine";
import { DESK_TOP } from "@/lib/story/script";
import { sentMail } from "@/lib/story/signals";

import { grow, SoftShadow, type Actor } from "./actor";
import type { DeskAssets } from "./assets";
import { fromPixels, type View } from "./pointCamera";

const SIZE = 1.15;
/** The top of the mat. */
const MAT = DESK_TOP + 0.0072;

/** How long it flies, and how long it slides over the mat, in seconds. */
const FLIES = 2.1;
const SLIDES = 0.6;

/** Where it touches the mat, and where it comes to rest: in the light of the lamp. */
const TOUCH = new Vector3(0.33, MAT + 0.052, 0.98);
const REST = new Vector3(0.55, MAT + 0.0235, 0.92);
/** There it lies on its keel and on one wing, and its nose looks at the lamp. */
const LYING = new Quaternion().setFromEuler(new Euler(0.66, 0.27, -0.126, "YZX"));

/** The message sets off this far away from the camera, right behind the button. */
const BUTTON_DISTANCE = 2.35;

/** Every message that a visitor sends comes flying out of the button, and lands on the desk. */
export function createPlane({ part, light }: DeskAssets): Actor {
  const plane = part("PaperPlane");
  const shadow = new SoftShadow(light, 0.24, 0.1, 0.05);
  const object = new Group();
  object.add(plane, shadow.object);

  /** Seconds since the last message was sent. */
  let since = Infinity;
  let from: { x: number; y: number } | null = null;
  let way: CatmullRomCurve3 | null = null;

  return {
    object,
    start: () =>
      sentMail.subscribe(() => {
        from = sentMail.get();
        way = null;
        since = 0;
      }),
    update(story: StoryEngine, view: View) {
      // It stays on the desk, but the other scenes need its place.
      const here = land(story.value((cue) => (cue.beat === "contact" ? 1 : 0)));
      object.visible = from !== null && here > 0.002;
      if (!object.visible || !from) return;

      way ??= wayFrom(fromPixels(from, BUTTON_DISTANCE, view));
      since += story.step;
      const flown = clamp(since / FLIES, 0, 1);
      const slid = clamp((since - FLIES) / SLIDES, 0, 1);

      grow(plane, here * SIZE * smooth(since, 0, 0.3));
      if (slid === 0) {
        // Thrown at first, then it only glides.
        const share = flown * (1.2 - 0.2 * flown);
        way.getPointAt(share, plane.position);
        plane.quaternion.copy(lookAlong(way.getTangentAt(share, ahead), 0.3 * Math.sin(share * 7)));
      } else {
        const gone = 1 - (1 - slid) ** 2;
        plane.position.lerpVectors(TOUCH, REST, gone);
        plane.quaternion.copy(lookAlong(way.getTangentAt(1, ahead), 0)).slerp(LYING, smooth(slid, 0, 0.8));
      }

      const { x, y, z } = plane.position;
      const heading = Math.atan2(-ahead.z, ahead.x);
      const strength = 0.6 * here * smooth(y - MAT, 0.55, 0.03);
      // In the air the shadow falls away from the lamp.
      shadow.cast(x - (y - REST.y) * 0.35, MAT + 0.0012, z, mix(heading, 0.27, slid), strength);
    },
  };
}

/** Up from the button, over to the desk, past the screen, and down onto the mat. */
function wayFrom(button: Vector3): CatmullRomCurve3 {
  return new CatmullRomCurve3([
    button,
    new Vector3(mix(button.x, -0.5, 0.42), Math.max(button.y + 0.4, 0.3), 1.35),
    new Vector3(-0.42, 0.31, 1.27),
    new Vector3(0.02, 0.0, 1.12),
    TOUCH,
  ]);
}

const ahead = new Vector3();
const up = new Vector3();
const side = new Vector3();
const basis = new Matrix4();
const turned = new Quaternion();

/** The nose looks ahead, and the wings lean to one side by an angle. */
function lookAlong(direction: Vector3, lean: number): Quaternion {
  side.crossVectors(direction, up.set(0, 1, 0)).normalize();
  up.crossVectors(side, direction);
  turned.setFromRotationMatrix(basis.makeBasis(direction, up, side));
  return turned.multiply(rolled.setFromAxisAngle(nose, lean));
}

const nose = new Vector3(1, 0, 0);
const rolled = new Quaternion();

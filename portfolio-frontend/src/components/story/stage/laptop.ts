import {
  BufferGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
} from "three";

import { mix, smooth } from "@/lib/animation/math";
import type { StoryEngine } from "@/lib/story/engine";
import { DESK_TOP } from "@/lib/story/script";

import { SoftShadow, type Actor } from "./actor";
import type { Box, DeskAssets } from "./assets";
import { glassMaterial, holeMaterial, ORDER } from "./materials";
import { layOnScreen, type View } from "./pointCamera";

/** The top of the mat. */
const MAT = DESK_TOP + 0.0072;
/** Where the laptop stands, and how far it is turned: in front of her, at her side, and in front of the visitor. */
const PLACES = [
  { x: 0, z: 0.33, angle: 0 },
  { x: -0.54, z: 0.46, angle: 0.42 - Math.PI },
  { x: 0, z: 0.66, angle: -Math.PI },
];
/** The place that it has in the 3D file. */
const OWN = PLACES[2];

/**
 * The laptop. It slides over the desk and turns around, and in the part about the skills it
 * rises and shows what is inside.
 */
export class Laptop implements Actor {
  /** The laptop, and its shadow: that one stays on the desk when the laptop does not. */
  readonly object: [Group, Mesh];
  /** Moves with the laptop. What stands on the keyboard goes in here. */
  readonly keyboard = new Group();
  /** How far it is above the desk. The layers inside of it push it up. */
  lift = 0;

  private readonly body = new Group();
  private readonly lid: Group;
  private readonly screen: Box;
  private readonly glass = glassMaterial();
  private readonly shadow: SoftShadow;

  constructor({ part, screen, light }: DeskAssets) {
    // The parts know where they are on the desk. From now on they belong to the laptop.
    const open = new Matrix4().compose(
      new Vector3(OWN.x, MAT, OWN.z),
      new Quaternion().setFromEuler(new Euler(0, OWN.angle, 0)),
      new Vector3(1, 1, 1),
    );
    const own = open.clone().invert();
    const base = part("LaptopBase");
    const lid = part("LaptopLid") as Group;
    const back = part("LaptopBack");
    for (const piece of [base, lid, back]) piece.applyMatrix4(own);

    this.screen = screen;
    this.lid = lid;
    const pane = screenGeometry(screen);
    const hole = new Mesh(pane, holeMaterial());
    hole.renderOrder = ORDER.hole;
    const glass = new Mesh(pane, this.glass);
    glass.renderOrder = ORDER.glass;
    lid.add(hole, glass);

    // Turned back, so that whatever is in here looks at the visitor when the screen does.
    this.keyboard.rotation.y = Math.PI;
    this.body.add(base, lid, back, this.keyboard);
    this.shadow = new SoftShadow(light, 0.7, 0.46, 0.07);
    this.object = [this.body, this.shadow.object];
  }

  update(story: StoryEngine, view: View): void {
    const { before, after, share } = story.between;
    const [from, to] = [PLACES[before.laptop], PLACES[after.laptop]];
    // It waits until the clock is out of its way.
    const gone = smooth(share, 0.2, 0.94);
    // While it is on its way it is lifted a little, so it does not scratch the desk.
    const hop = from === to ? 0 : Math.sin(Math.PI * gone) * 0.045;
    const x = mix(from.x, to.x, gone);
    const z = mix(from.z, to.z, gone);
    const angle = mix(from.angle, to.angle, smooth(share, 0.2, 1));

    this.body.position.set(x, MAT + hop + this.lift, z);
    this.body.rotation.y = angle;
    // Nobody sees the screen while it looks at her.
    const facing = story.value((cue) => (cue.laptop === 0 ? 0 : 1));
    this.glass.uniforms.uOn.value = smooth(facing, 0.72, 0.98);

    // When it is lifted, its layers stand below it, and their shadow is the same one.
    this.shadow.cast(x, DESK_TOP + 0.009, z, angle, 0.62 * (1 - hop * 4));

    this.showScreen(story.screen, view);
  }

  /** Lays the page that the screen shows exactly onto it. */
  private showScreen(element: HTMLElement | null, view: View): void {
    if (!element) return;
    this.body.updateMatrixWorld();
    const isOn = this.glass.uniforms.uOn.value > 0;
    const seen = isOn && layOnScreen(element, this.lid, this.screen, view);
    element.style.visibility = seen ? "visible" : "hidden";
  }
}

/** The screen as a rectangle in front of the lid, with 0, 0 at its lower left corner. */
function screenGeometry([low, high]: Box): BufferGeometry {
  const y = low[1] - 0.0004;
  const geometry = new BufferGeometry();
  // For the visitor, left is where x is largest, and up is where z is smallest.
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      [high[0], y, high[2], low[0], y, high[2], low[0], y, low[2], high[0], y, low[2]],
      3,
    ),
  );
  geometry.setAttribute("uv", new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

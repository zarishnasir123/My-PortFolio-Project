import { Vector3, Vector4, type IUniform, type Texture } from "three";

import { Cat } from "@/lib/story/cat";
import type { StoryEngine } from "@/lib/story/engine";
import { DESK_TOP } from "@/lib/story/script";
import { catAnswer, catButton, catPets, type Answer } from "@/lib/story/signals";

import type { Actor } from "./actor";
import type { Character } from "./character";
import { inPixels, type View } from "./pointCamera";

/**
 * The print on her hoodie: a word, and below it a cat that minds what the visitor does.
 *
 * It is a layer in the shader of the cloth, so it moves, breathes and gets dark with it. Its
 * picture has 1320 by 1150 pixels: the print in the upper 700 rows, below it the word that it
 * can turn into (200 rows), and then the face two more times (660 by 250), with the eyes of a
 * happy cat and with closed ones. The pupils and the lids are drawn by the shader.
 */

/** Its upper left corner and its size, on her: right below the laces, and between the sleeves. */
const PRINT = { left: -0.303, top: -0.096, width: 0.66, height: 0.35 };
/** The front of the hoodie, and on it the middle between the eyes of the cat. */
const FRONT = -0.022;
const FACE = { x: PRINT.left + 0.33, y: PRINT.top - 0.231 };

/** The time in which the print comes up, if it is late. In seconds. */
const FADE = 0.5;

export interface PrintUniforms extends Record<string, IUniform> {
  uPrint: IUniform<Texture | null>;
  /** How much of it is there. */
  uPrinted: IUniform<number>;
  /** Where the pupils are, how wide they are, and how far the lids are down. */
  uEyes: IUniform<Vector4>;
  /** The slope of the lids, the happy eyes, the word, and how far the purring moves it. */
  uMood: IUniform<Vector4>;
}

export function createPrint(): PrintUniforms {
  return {
    uPrint: { value: null },
    uPrinted: { value: 0 },
    uEyes: { value: new Vector4(0, 0, 0.45, 0.34) },
    uMood: { value: new Vector4(0.12, 0, 0, 0) },
  };
}

/** Where a point of the cloth is on the print, in pixels. It needs "vPlace", its place in the scene. */
export const PRINT_VERTEX = /* glsl */ `
  vPrint = vec2(transformed.x - ${PRINT.left.toFixed(4)}, ${PRINT.top.toFixed(4)} + modelMatrix[3].y - vPlace.y) * 2000.0;
`;

/** The colour of the cloth with the print on it. */
export const PRINT_FRAGMENT = /* glsl */ `
  uniform sampler2D uPrint;
  uniform float uPrinted;
  uniform vec4 uEyes;
  uniform vec4 uMood;
  varying vec2 vPrint;

  // The lower edge of the word, and from the left edge the middle of the print.
  const float WORD = 186.0;
  const float MIDDLE = 660.0;

  vec4 threads(vec2 at, vec2 across, vec2 down) {
    const vec2 SIZE = vec2(1320.0, 1150.0);
    return textureGrad(uPrint, at / SIZE, across / SIZE, down / SIZE);
  }

  /** 1 inside of a shape and 0 outside. The distance is 1 at its edge. */
  float within(float away, float soft) {
    return 1.0 - smoothstep(1.0 - soft, 1.0 + soft, away);
  }

  vec3 printed(vec3 cloth) {
    vec2 at = vPrint + vec2(uMood.w, 0.0);
    // A little sharper than the graphics card would take it, like the other pictures of her.
    vec2 across = dFdx(vPrint) * 0.66;
    vec2 down = dFdy(vPrint) * 0.66;
    if (uPrinted == 0.0 || at.x < 0.0 || at.y < 0.0 || at.x > 1320.0 || at.y > 700.0) return cloth;

    // The letters turn over one after the other. Each one has 160 pixels.
    float light = 1.15;
    if (at.y < WORD) {
      float letter = clamp(floor((at.x - 20.0) / 160.0), 0.0, 7.0);
      float turned = clamp(uMood.z * 2.4 - letter * 0.2, 0.0, 1.0);
      float height = max(abs(cos(turned * 3.14159)), 0.02);
      at.y = (at.y - 100.0) / height + 100.0;
      if (at.y < 0.0 || at.y > WORD) return cloth;
      across.y /= height;
      down.y /= height;
      light *= 0.5 + 0.5 * height;
      if (turned > 0.5) at.y += 700.0;
    }
    vec4 ink = threads(at, across, down);

    // Both eyes at once: "eye" is 1 at the edge, and its x goes away from the nose.
    vec2 eye = (vec2(abs(at.x - MIDDLE), at.y) - vec2(168.0, 462.0)) / vec2(92.0, 84.0);
    if (abs(eye.x) < 1.12 && abs(eye.y) < 1.16) {
      float side = sign(at.x - MIDDLE);
      float soft = 0.9 * length(down) / 84.0;
      float inside = within(length(eye), soft);
      vec2 look = uEyes.xy * vec2(0.42 * side, 0.34);
      float pupil = within(length((eye - look) / vec2(uEyes.z, 0.74)), soft / uEyes.z);
      ink.rgb = mix(ink.rgb, vec3(0.0066, 0.0035, 0.0044), pupil * inside);
      vec2 glint = (eye - look * 0.75 - vec2(0.2 * side, -0.3)) / vec2(0.15, 0.17);
      ink.rgb = mix(ink.rgb, vec3(1.0, 0.95, 0.89), within(length(glint), soft / 0.16) * inside);

      // The lids come down from above, with a pink seam.
      float edge = -1.12 + 2.24 * uEyes.w + uMood.x * eye.x;
      vec2 cell = at - vec2(330.0, 340.0);
      vec4 closed = threads(cell + vec2(660.0, 900.0), across, down);
      ink = mix(ink, closed, smoothstep(-soft, soft, edge - eye.y));
      float away = (eye.y - edge) / 0.055;
      float seam = exp(-away * away);
      ink.rgb = mix(ink.rgb, vec3(0.80, 0.40, 0.44), seam * inside * (1.0 - smoothstep(0.85, 1.0, uEyes.w)));
      ink = mix(ink, threads(cell + vec2(0.0, 900.0), across, down), uMood.y);
    }

    // It lies in the same folds as the cloth.
    float fold = 0.55 + 0.45 * min(dot(cloth, vec3(1.0)) / 0.193, 1.2);
    return mix(cloth, ink.rgb * fold * light, ink.a * uPrinted);
  }
`;

/** Brings the cat to life, and lays the button over it with which the visitor pets it. */
export class Hoodie implements Actor {
  /** All of it is a part of her. */
  readonly object = [];

  private readonly picture: Texture;
  private readonly her: Character;
  private readonly cat = new Cat();
  private told: Answer | null = null;
  private wasHere = false;

  constructor(picture: Texture, her: Character) {
    this.picture = picture;
    this.her = her;
  }

  start(): () => void {
    this.her.print.uPrint.value = this.picture;
    const stop = catPets.subscribe(() => this.cat.pet());
    return () => {
      stop();
      placeButton(null);
      catAnswer.set(null);
    };
  }

  update(story: StoryEngine, view: View): void {
    const { object, print, cursor } = this.her;
    // On the way to her and back the laptop stands in front of the cat.
    const isHere = object.visible && story.inBeat("about") > 0.97;
    if (isHere && !this.wasHere) this.cat.wake();
    this.wasHere = isHere;

    const face = this.inWindow(FACE.x, FACE.y, view);
    const unit = this.inWindow(FACE.x + 1, FACE.y, view).x - face.x;
    const at = isHere && cursor ? { x: (cursor.x - face.x) / unit, y: (cursor.y - face.y) / unit } : null;
    this.cat.step(story.step, at);

    const { pose, answer } = this.cat;
    print.uPrinted.value = Math.min(1, print.uPrinted.value + story.step / FADE);
    print.uEyes.value.set(pose.lookX, pose.lookY, pose.pupils, pose.lids);
    print.uMood.value.set(pose.slope, pose.happy, pose.word, pose.purr * 2000);

    if (answer !== this.told) {
      this.told = answer;
      catAnswer.set(answer);
    }
    if (!isHere) {
      placeButton(null);
      return;
    }
    const start = this.inWindow(PRINT.left, PRINT.top, view);
    // Its lower edge is behind the desk.
    const end = this.inWindow(PRINT.left + PRINT.width, DESK_TOP - object.position.y, view);
    placeButton({ ...start, width: end.x - start.x, height: end.y - start.y });
  }

  /** Where a point on the front of the hoodie is in the window, in pixels. */
  private inWindow(x: number, y: number, view: View): { x: number; y: number } {
    return inPixels(point.set(x, y, FRONT).applyMatrix4(this.her.object.matrixWorld), view);
  }
}

const point = new Vector3();

/** Lays the button over the print. The scene of the section fills the window while she is there. */
function placeButton(box: { x: number; y: number; width: number; height: number } | null): void {
  const style = catButton.get()?.style;
  if (!style) return;
  style.visibility = box ? "visible" : "";
  if (!box) return;
  style.translate = `${box.x.toFixed(1)}px ${box.y.toFixed(1)}px`;
  style.width = `${box.width.toFixed(0)}px`;
  style.height = `${box.height.toFixed(0)}px`;
}

import {
  Color,
  Group,
  LinearSRGBColorSpace,
  MathUtils,
  Vector3,
  type IUniform,
  type Mesh,
  type MeshBasicMaterial,
  type Object3D,
} from "three";

import { Attention } from "@/components/avatar/attention";
import { Company, type Offset } from "@/components/avatar/company";
import {
  AvatarMotion,
  gazeTowards,
  nextBlinkDelay,
  readRange,
  type Gaze,
  type Pose,
} from "@/components/avatar/motion";
import { mix, smooth } from "@/lib/animation/math";
import type { StoryEngine } from "@/lib/story/engine";
import { DESK_TOP } from "@/lib/story/script";
import { catAnswer } from "@/lib/story/signals";

import { isThere, type Actor } from "./actor";
import type { DeskAssets } from "./assets";
import { createPrint, PRINT_FRAGMENT, PRINT_VERTEX, type PrintUniforms } from "./hoodie";
import { inPixels, type View } from "./pointCamera";

/** The distance from her face to the glass that the cursor moves on, in units of the scene. */
const GLASS_DISTANCE = 1.05;

/** Half the size of the area around her eyes in which the cursor makes her smile, in units. */
const SMILE_AREA = { x: 0.2, y: 0.24 };

/** She turns this share of the way to a camera that stands at her side. Her eyes do the rest. */
const TURN_SHARE = 0.65;

/**
 * Her hoodie ends right below the top of the desk. A camera that looks from further up would
 * see where, so from this height on its lower edge is drawn out: how much, and down to where
 * it can be seen at all.
 */
const HEM = { from: DESK_TOP + 0.07, stretch: 1.4, until: DESK_TOP - 0.1 };

/**
 * She sits at the desk, looks at the cursor, blinks, breathes and smiles. In the first picture
 * her eyes never leave the cursor. Later, beside the texts, she has a life of her own.
 */
export class Character implements Actor {
  readonly object = new Group();
  /** The print on her hoodie, see hoodie.ts. */
  readonly print: PrintUniforms = createPrint();
  /** Where in the window the cursor is, or whatever else she can see there. */
  cursor: { x: number; y: number } | null = null;

  /** How much of her has gone, and the colour of the page that she fades into. */
  private readonly gone: IUniform<number> = { value: 0 };
  private readonly paper: IUniform<Color> = { value: readPaper() };
  private readonly attention = new Attention();
  private readonly company = new Company();
  /** Whether she sits beside a text now, and not in the first picture. */
  private isBeside = false;
  private readonly motion: AvatarMotion;
  private readonly parts: Parts;
  private nextBlink = 2;

  constructor({ avatar }: DeskAssets) {
    this.motion = new AvatarMotion(readRange(avatar.asset.extras?.naturalRangeDeg));
    this.parts = findParts(avatar.scene);
    avatar.scene.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const print = mesh.name === "Torso" ? this.print : null;
      prepareMaterial(mesh.material as MeshBasicMaterial, { uGone: this.gone, uPaper: this.paper }, print);
    });
    this.object.add(avatar.scene);
  }

  start(): () => void {
    const ends = [
      this.attention.start(),
      catAnswer.subscribe(() => {
        const answer = catAnswer.get();
        if (answer?.status === 200) this.company.enjoy();
        else if (answer) this.company.read();
      }),
    ];
    return () => ends.forEach((end) => end());
  }

  update(story: StoryEngine, view: View): void {
    const seated = smooth(
      story.value((cue) => cue.seated),
      0.35,
      0.95,
    );
    if (!isThere(this.object, seated)) return;
    this.gone.value = 1 - seated;

    this.object.position.y = story.value((cue) => cue.raised) + Math.sin(story.time * 1.5) * 0.0022;
    const { x, z } = view.camera.position;
    const toCamera = MathUtils.radToDeg(Math.atan2(x, z));
    this.object.rotation.y = MathUtils.degToRad(toCamera * TURN_SHARE);
    this.object.updateMatrixWorld();

    const aside = toCamera * (1 - TURN_SHARE);
    const { gaze, onFace, away } = this.look(view, aside);

    // In the first picture that is all. Beside a text she mostly looks at the visitor.
    const home = story.inBeat("home");
    const isBeside = home < 0.4 && seated > 0.4;
    if (isBeside && !this.isBeside) this.company.welcome();
    this.isBeside = isBeside;
    const own = this.company.step(story.step, away, { yaw: gaze.yaw - aside, pitch: gaze.pitch });

    this.motion.setSmile(onFace || (isBeside && own.smile));
    if (story.time > this.nextBlink || (isBeside && own.blink)) {
      this.motion.startBlink();
      this.nextBlink = story.time + nextBlinkDelay();
    }
    this.motion.step(
      story.step,
      { yaw: mix(own.gaze.yaw + aside, gaze.yaw, home), pitch: mix(own.gaze.pitch, gaze.pitch, home) },
      { yaw: own.posture.yaw * (1 - home), pitch: own.posture.pitch * (1 - home) },
    );
    applyPose(this.parts, this.motion.pose);
  }

  /**
   * The gaze that meets the cursor, whether that is on her face, and how far away from her eyes
   * it is. The camera is "aside" degrees away.
   */
  private look(view: View, aside: number): { gaze: Gaze; onFace: boolean; away: Offset | null } {
    const target = this.attention.at(performance.now());
    this.cursor = target && "x" in target ? target : null;
    if (target === null) return { gaze: { yaw: aside, pitch: 0 }, onFace: false, away: null };
    if ("gaze" in target) return { gaze: target.gaze, onFace: false, away: null };

    const { eyes, head } = this.parts;
    face.set(0, 0, 0);
    for (const eye of eyes) face.add(eye.getWorldPosition(one));
    if (eyes.length > 0) face.divideScalar(eyes.length);
    else head.getWorldPosition(face);

    const from = inPixels(face, view);
    // How many pixels one unit has at her face.
    const unit = Math.abs(inPixels(one.copy(face).setY(face.y + 1), view).y - from.y);
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const { yaw, pitch } = gazeTowards(dx, dy, unit * GLASS_DISTANCE);
    return {
      gaze: { yaw: yaw + aside, pitch },
      onFace: Math.abs(dx) < unit * SMILE_AREA.x && Math.abs(dy) < unit * SMILE_AREA.y,
      away: { x: dx / unit, y: dy / unit },
    };
  }
}

const face = new Vector3();
const one = new Vector3();

interface Parts {
  head: Object3D;
  eyes: Object3D[];
  /** Every mesh that can blink or smile, and the neck. */
  shapes: { influences: number[]; blink?: number; smile?: number; neck?: number }[];
}

/**
 * Finds the parts by the names they have in the model file: Head, Eye_L and Eye_R, and the
 * shape keys "blink", "smile" and "neck".
 *
 * What a model does not have simply does not move. Without a Head all of her turns instead.
 */
function findParts(scene: Object3D): Parts {
  const head = scene.getObjectByName("Head") ?? scene;
  const eyes = ["Eye_L", "Eye_R"]
    .map((name) => scene.getObjectByName(name))
    .filter((eye) => eye !== undefined);

  const shapes: Parts["shapes"] = [];
  scene.traverse((object) => {
    const { morphTargetDictionary: names, morphTargetInfluences: influences } = object as Mesh;
    if (!names || !influences) return;
    shapes.push({ influences, blink: names.blink, smile: names.smile, neck: names.neck });
  });
  return { head, eyes, shapes };
}

function applyPose({ head, eyes, shapes }: Parts, pose: Pose): void {
  turn(head, pose.headYaw, pose.headPitch);
  for (const eye of eyes) turn(eye, pose.eyeYaw, pose.eyePitch);
  for (const { influences, blink, smile, neck } of shapes) {
    if (blink !== undefined) influences[blink] = pose.blink;
    if (smile !== undefined) influences[smile] = pose.smile;
    if (neck !== undefined) influences[neck] = pose.neck;
  }
}

function turn(part: Object3D, yaw: number, pitch: number): void {
  part.rotation.set(MathUtils.degToRad(pitch), MathUtils.degToRad(yaw), 0, "YXZ");
}

/** The colour behind the scene. */
function readPaper(): Color {
  const [red, green, blue] = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) ?? [];
  // The shader mixes the colours as they are on the screen, so three.js must not convert them.
  return new Color().setRGB(Number(red) / 255, Number(green) / 255, Number(blue) / 255, LinearSRGBColorSpace);
}

/**
 * Even light is painted into her textures. Here the lamp shines on her from the side, so she
 * gets warmer there and darker on the other side. When she leaves, she fades into the page.
 * Only her hoodie has a print.
 */
function prepareMaterial(
  material: MeshBasicMaterial,
  uniforms: Record<string, IUniform>,
  print: PrintUniforms | null,
): void {
  // The outline of the hair is cut out of its texture, pixel by pixel. This smooths the
  // steps along the cut.
  if (material.alphaTest > 0) material.alphaToCoverage = true;
  // The soft shadows are single layers. By default three.js draws them twice, once for each
  // side.
  material.forceSinglePass = true;
  if (material.map) material.map.anisotropy = 4;
  if (material.transparent) material.defines = { ...material.defines, SHADE: "" };
  if (print) material.defines = { ...material.defines, PRINT: "" };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, print, {
      uHem: { value: new Vector3(HEM.from, HEM.stretch, HEM.until) },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        /* glsl */ `
          uniform vec3 uHem;
          varying vec3 vPlace;
          #ifdef PRINT
            varying vec2 vPrint;
          #endif
          void main() {
        `,
      )
      .replace(
        "#include <project_vertex>",
        /* glsl */ `
          vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vPlace.y -= max(0.0, uHem.x - transformed.y) * uHem.y;
          #ifdef PRINT
            ${PRINT_VERTEX}
          #endif
          vec4 mvPosition = viewMatrix * vec4(vPlace, 1.0);
          gl_Position = projectionMatrix * mvPosition;
        `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        /* glsl */ `
          uniform float uGone;
          uniform vec3 uPaper;
          uniform vec3 uHem;
          varying vec3 vPlace;
          #ifdef PRINT
            ${PRINT_FRAGMENT}
          #endif
          void main() {
            // What is below the desk cannot be seen, wherever the camera is.
            if (vPlace.y < uHem.z) discard;
        `,
      )
      // The graphics card likes to take a smaller and softer version of a picture than it has to.
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
          #ifdef USE_MAP
            diffuseColor *= texture2D(map, vMapUv, -0.6);
          #endif
          #ifdef PRINT
            diffuseColor.rgb = printed(diffuseColor.rgb);
          #endif
        `,
      )
      // The outline of three.js begins at the cut and gets one pixel too thin. This one is
      // half inside of it and half outside.
      .replace(
        "#include <alphatest_fragment>",
        /* glsl */ `
          #ifdef USE_ALPHATEST
            diffuseColor.a = clamp((diffuseColor.a - alphaTest) / max(fwidth(diffuseColor.a), 0.0001) + 0.5, 0.0, 1.0);
            if (diffuseColor.a == 0.0) discard;
          #endif
        `,
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
          float lamp = 1.0 - smoothstep(0.25, 1.15, distance(vPlace, vec3(0.62, 0.42, 0.45)));
          outgoingLight *= mix(vec3(0.60, 0.45, 0.46), vec3(1.14, 0.90, 0.72), lamp);
          #include <opaque_fragment>
        `,
      )
      .replace(
        "#include <colorspace_fragment>",
        /* glsl */ `
          #include <colorspace_fragment>
          #ifdef SHADE
            gl_FragColor.a *= 1.0 - uGone;
          #else
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uPaper, uGone);
          #endif
        `,
      );
  };
}

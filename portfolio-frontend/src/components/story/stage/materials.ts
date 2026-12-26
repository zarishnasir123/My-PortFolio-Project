import {
  Color,
  CustomBlending,
  DoubleSide,
  GreaterDepth,
  NoBlending,
  OneFactor,
  ShaderMaterial,
  Vector3,
  Vector4,
  ZeroFactor,
  type IUniform,
  type Texture,
} from "three";

import { DESK_TOP } from "@/lib/story/script";

/**
 * The materials of the 3D scene.
 *
 * There are no lights in it. The light of the lamp was worked out beforehand and is part of
 * the pictures. So the graphics card only looks up colours, and the shadows are as soft as in
 * a film. What gets its colour here, like the writing, is a little warmer and darker for it.
 */

/** What changes on the desk, for all materials that lie on it. */
export interface StageLight {
  /** The part of the desk that is there: its middle (x, z) and half of its size. */
  island: IUniform<Vector4>;
  /** Whether the things on the desk throw a shadow: the clock, mug to lamp, and the notebook. */
  things: IUniform<Vector3>;
}

export function createLight(): StageLight {
  return {
    island: { value: new Vector4(0, 0.7, 5, 3) },
    things: { value: new Vector3(1, 1, 1) },
  };
}

/** The order in which the see-through things are drawn, after all others. */
export const ORDER = { solidEdges: 1, desk: 2, shadow: 3, hole: 4, glass: 5 };

/** How wide the edge of the island is, over which the desk fades into the page. */
const ISLAND = /* glsl */ `
  uniform vec4 uIsland;
  float island(vec3 place) {
    vec2 out_ = max(abs(place.xz - uIsland.xy) - uIsland.zw, 0.0);
    return 1.0 - smoothstep(0.0, 0.42, length(out_));
  }
`;

/** How something rises out of the ground. */
export interface Growth {
  amount: IUniform<number>;
  ground: Vector3;
  /**
   * With 0 all of it rises at once. With more it goes from the left to the right, like a wave.
   * That is only for many small things side by side: something long would cover what is on it.
   */
  wave: number;
}

/** Something whose light is part of its picture. */
export function bakedMaterial(picture: Texture, growth?: Growth): ShaderMaterial {
  return new ShaderMaterial({
    defines: growth ? { GROWS: "" } : {},
    uniforms: {
      uPicture: { value: picture },
      uGrown: growth?.amount ?? { value: 1 },
      uGround: { value: growth?.ground ?? new Vector3() },
      uWave: { value: growth?.wave ?? 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uGrown;
      uniform vec3 uGround;
      uniform float uWave;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 place = modelMatrix * vec4(position, 1.0);
        #ifdef GROWS
          float wait = clamp((place.x - uGround.x) / 0.66 + 0.5, 0.0, 1.0) * uWave;
          float rest = 1.0 - clamp(uGrown * (1.0 + uWave) - wait, 0.0, 1.0);
          float size = 1.0 - rest * rest * (2.4 * rest - 1.4);
          // It never gets completely flat, because then the graphics card could not tell any
          // more what is on top, and the dark undersides would show.
          place.y = uGround.y + (place.y - uGround.y) * max(size, 0.02);
        #endif
        gl_Position = projectionMatrix * viewMatrix * place;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPicture;
      varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(texture2D(uPicture, vUv).rgb, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export interface DeskPictures {
  wood: Texture;
  /** The light on the desk, seen from straight above: with the things on it, and without. */
  light: Texture;
  lightEmpty: Texture;
}

/** The desk, the mat and its seam. They fade out where the island ends. */
export function deskMaterial(
  look: "wood" | "felt" | "thread",
  pictures: DeskPictures,
  light: StageLight,
): ShaderMaterial {
  return new ShaderMaterial({
    defines: look === "wood" ? { WOOD: "" } : {},
    uniforms: {
      uWood: { value: pictures.wood },
      uColour: { value: new Color(look === "felt" ? "#7c2c42" : "#d9a3a2") },
      uLight: { value: pictures.light },
      uLightEmpty: { value: pictures.lightEmpty },
      uIsland: light.island,
      uThings: light.things,
      uTop: { value: DESK_TOP },
    },
    vertexShader: /* glsl */ `
      varying vec3 vPlace;
      void main() {
        vec4 place = modelMatrix * vec4(position, 1.0);
        vPlace = place.xyz;
        gl_Position = projectionMatrix * viewMatrix * place;
      }
    `,
    fragmentShader: /* glsl */ `
      ${ISLAND}
      uniform sampler2D uWood;
      uniform vec3 uColour;
      uniform sampler2D uLight;
      uniform sampler2D uLightEmpty;
      uniform vec3 uThings;
      uniform float uTop;
      varying vec3 vPlace;

      void main() {
        // The pictures of the light show 5.2 by 1.3 units of the desk.
        vec2 at = vec2(vPlace.x / 5.2 + 0.5, (vPlace.z - 0.04) / 1.3);
        float things = mix(uThings.x, uThings.y, smoothstep(-0.25, 0.25, vPlace.x));
        // The notebook begins right in front of the lamp, so the line between the two is bent.
        float edge = mix(1.15, 1.02, smoothstep(0.38, 0.5, vPlace.z));
        things = mix(things, uThings.z, smoothstep(edge, edge + 0.16, vPlace.x));
        vec3 light = mix(texture2D(uLightEmpty, at).rgb, texture2D(uLight, at).rgb, things);
        light *= 2.0 * light;

        #ifdef WOOD
          // Down the front the wood goes on, a little darker.
          float below = max(0.0, uTop - vPlace.y);
          vec3 colour = texture2D(uWood, vec2(vPlace.x / 2.4, (vPlace.z + below - 0.06) / 1.26)).rgb;
          colour *= 1.0 - 0.34 * smoothstep(0.002, 0.014, below);
        #else
          vec3 colour = uColour;
        #endif

        gl_FragColor = vec4(colour * light, island(vPlace));
        #include <colorspace_fragment>
        gl_FragColor.rgb *= gl_FragColor.a;
      }
    `,
    transparent: true,
    premultipliedAlpha: true,
  });
}

/** Writing on a surface. The picture holds the colour and where there is any. */
export function inkMaterial(picture: Texture): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uPicture: { value: picture },
      /** How many rows are written, and how many there are, from v = 0 on. */
      uWritten: { value: 1 },
      uRows: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uPicture;
      uniform float uWritten;
      uniform float uRows;
      varying vec2 vUv;
      void main() {
        vec4 ink = texture2D(uPicture, vUv);
        float row = vUv.y * uRows;
        float here = clamp(uWritten - floor(row), 0.0, 1.0);
        ink.a *= 1.0 - smoothstep(here - 0.012, here + 0.001, vUv.x * 0.98 + 0.001);
        gl_FragColor = vec4(ink.rgb * vec3(0.86, 0.72, 0.62), ink.a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: DoubleSide,
  });
}

/** One plain colour, for signs like a route or a ring. */
export function plainMaterial(colour: string): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uColour: { value: new Color(colour) },
      uOpacity: { value: 1 },
      /** Only the part of a line up to here is there. Its texture coordinate runs along it. */
      uUntil: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour;
      uniform float uOpacity;
      uniform float uUntil;
      varying vec2 vUv;
      void main() {
        if (vUv.x > uUntil) discard;
        gl_FragColor = vec4(uColour * vec3(0.95, 0.8, 0.7), uOpacity);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    side: DoubleSide,
  });
}

/** Small balls with a colour of their own, lit from the upper left. See beads.ts. */
export function beadMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vColour;
      void main() {
        vColour = instanceColor;
        vNormal = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vColour;
      void main() {
        float towardsLight = dot(normalize(vNormal), normalize(vec3(-0.42, 0.8, 0.42)));
        vec3 colour = vColour * (0.72 + 0.34 * towardsLight) + 0.5 * pow(max(towardsLight, 0.0), 22.0);
        gl_FragColor = vec4(colour * vec3(0.92, 0.76, 0.66), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** The soft shadow of something that moves. It lies on a plane of 1 by 1. */
export function shadowMaterial(light: StageLight): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      /** The size of what throws the shadow, and how soft its edge is. */
      uSize: { value: new Vector3(0.7, 0.5, 0.1) },
      uStrength: { value: 0.5 },
      uIsland: light.island,
    },
    vertexShader: /* glsl */ `
      uniform vec3 uSize;
      varying vec2 vAt;
      varying vec3 vPlace;
      void main() {
        vec2 size = uSize.xy + 2.0 * uSize.z;
        vAt = position.xy * size;
        vec4 place = modelMatrix * vec4(position.xy * size, 0.0, 1.0);
        vPlace = place.xyz;
        gl_Position = projectionMatrix * viewMatrix * place;
      }
    `,
    fragmentShader: /* glsl */ `
      ${ISLAND}
      uniform vec3 uSize;
      uniform float uStrength;
      varying vec2 vAt;
      varying vec3 vPlace;
      void main() {
        vec2 out_ = abs(vAt) - uSize.xy * 0.5 + uSize.z * 0.6;
        float edge = length(max(out_, 0.0)) + min(max(out_.x, out_.y), 0.0);
        float shade = 1.0 - smoothstep(-uSize.z * 0.5, uSize.z * 1.5, edge);
        float alpha = shade * uStrength * island(vPlace);
        gl_FragColor = vec4(vec3(0.075, 0.02, 0.03) * alpha, alpha);
      }
    `,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
}

/**
 * A hole in the picture, in the shape of what it is put on. The screen of the laptop is a
 * piece of the page that lies below the 3D scene, and shows through this hole.
 */
export function holeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "void main() { gl_FragColor = vec4(0.0); }",
    transparent: true,
    blending: NoBlending,
  });
}

/** The glass over the screen: a little light that falls across it, and dark while it is off. */
export function glassMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uOn: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOn;
      varying vec2 vUv;
      void main() {
        float band = smoothstep(0.52, 0.60, vUv.x + vUv.y * 0.35) * (1.0 - smoothstep(0.88, 1.02, vUv.x + vUv.y * 0.35));
        float shine = 0.05 * band * vUv.y;
        float dark = 1.0 - uOn;
        gl_FragColor = vec4(vec3(0.035, 0.028, 0.036) * dark + shine, clamp(dark + shine, 0.0, 1.0));
      }
    `,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

/**
 * Along a smooth cut-out the graphics card stores the full colour, but an opacity below 1.
 * The page would shine through there as a line of bright dots.
 *
 * This material goes on a rectangle behind everything that fills the window. It is drawn
 * only where something is in front of it, and changes nothing but the opacity, back to 1.
 */
export function solidEdgesMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: "void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }",
    fragmentShader: "void main() { gl_FragColor = vec4(1.0); }",
    depthFunc: GreaterDepth,
    depthWrite: false,
    transparent: true,
    blending: CustomBlending,
    blendSrc: ZeroFactor,
    blendDst: OneFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: ZeroFactor,
  });
}

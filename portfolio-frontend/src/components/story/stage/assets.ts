import {
  LinearFilter,
  LinearMipmapLinearFilter,
  MirroredRepeatWrapping,
  NoColorSpace,
  SRGBColorSpace,
  Texture,
  type Material,
  type Mesh,
  type Object3D,
} from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";

import {
  bakedMaterial,
  createLight,
  deskMaterial,
  inkMaterial,
  type Growth,
  type StageLight,
} from "./materials";

/**
 * The files of the 3D scene, in public/story/ and public/avatar/. Browsers keep them for a
 * while, so a changed file needs a new number here and in its name.
 */
const STORY = "/story/v3";
const AVATAR = "/avatar/avatar-v3.glb";

/** A box from its lowest corner to its highest. */
export type Box = readonly [low: readonly number[], high: readonly number[]];

/** A piece of the 3D files, with all that is needed to put it on the stage. */
export interface AssetPack {
  /** One part by its name in the file. It turns around the point that belongs to it. */
  part(name: string): Object3D;
  /** The material of a picture, for a part that rises out of the ground. */
  growing(picture: string, growth: Growth): Material;
  textures: Texture[];
}

export interface DeskAssets extends AssetPack {
  light: StageLight;
  avatar: GLTF;
  /** The screen of the laptop, as seen from the hinge. */
  screen: Box;
}

/** Everything for the first picture: the desk, the laptop and her. */
export async function loadDesk(signal: AbortSignal, small: boolean): Promise<DeskAssets> {
  const light = createLight();
  const get = (name: string, isColour = true) => loadPicture(name, isColour, small, signal);

  const [model, avatar, laptop, things, wood, onDesk, onEmptyDesk] = await Promise.all([
    loadModel(`${STORY}/desk.glb`, signal),
    loadModel(AVATAR, signal),
    get("laptop"),
    get("things"),
    get("wood"),
    get("light", false),
    get("light-empty", false),
  ]);
  wood.wrapS = MirroredRepeatWrapping;
  wood.wrapT = MirroredRepeatWrapping;

  const pictures = { wood, light: onDesk, lightEmpty: onEmptyDesk };
  const pack = dress(model, { laptop, things }, {
    wood: deskMaterial("wood", pictures, light),
    felt: deskMaterial("felt", pictures, light),
    thread: deskMaterial("thread", pictures, light),
  });

  return {
    ...pack,
    textures: [...pack.textures, ...Object.values(pictures)],
    light,
    avatar,
    screen: model.asset.extras?.screen as Box,
  };
}

/** What comes later: the small worlds of the projects, and the inside of the laptop. */
export async function loadInside(signal: AbortSignal, small: boolean): Promise<AssetPack> {
  const names = ["worlds-1", "worlds-2", "inside"];
  const [model, ...pictures] = await Promise.all([
    loadModel(`${STORY}/inside.glb`, signal),
    ...names.map((name) => loadPicture(name, true, small, signal)),
  ]);
  return dress(model, Object.fromEntries(names.map((name, index) => [name, pictures[index]])));
}

/** Gives every part of a file its material. The file only says how each one is called. */
function dress(
  model: GLTF,
  pictures: Record<string, Texture>,
  others: Record<string, Material> = {},
): AssetPack {
  const materials: Record<string, Material> = { ...others };
  for (const [name, picture] of Object.entries(pictures)) materials[name] = bakedMaterial(picture);

  const parts = new Map(model.scene.children.map((part) => [part.name, part]));
  const nothing = new Texture();
  model.scene.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const { name } = mesh.material as Material;
    // The writing is drawn in the browser, by whoever knows the texts.
    mesh.material = materials[name] ?? inkMaterial(nothing);
  });

  return {
    part(name) {
      const part = parts.get(name);
      if (!part) throw new Error(`The 3D file has no part with the name ${name}.`);
      return part;
    },
    growing: (picture, growth) => bakedMaterial(pictures[picture], growth),
    textures: Object.values(pictures),
  };
}

async function loadModel(address: string, signal: AbortSignal): Promise<GLTF> {
  const response = await get(address, signal);
  return new GLTFLoader().parseAsync(await response.arrayBuffer(), "");
}

/** A picture that the browser unpacks next to the page, so that nothing stops meanwhile. */
async function loadPicture(
  name: string,
  isColour: boolean,
  small: boolean,
  signal: AbortSignal,
): Promise<Texture> {
  const response = await get(`${STORY}/${name}.webp`, signal);
  const blob = await response.blob();
  const options: ImageBitmapOptions = { premultiplyAlpha: "none", colorSpaceConversion: "none" };
  let bitmap = await createImageBitmap(blob, options);
  if (small && bitmap.width > 1024) {
    const large = bitmap;
    bitmap = await createImageBitmap(large, { resizeWidth: large.width / 2, resizeQuality: "high" });
    large.close();
  }

  const texture = new Texture(bitmap);
  texture.name = name;
  texture.colorSpace = isColour ? SRGBColorSpace : NoColorSpace;
  // In a .glb file the pictures start at the top.
  texture.flipY = false;
  texture.minFilter = isColour ? LinearMipmapLinearFilter : LinearFilter;
  texture.generateMipmaps = isColour;
  texture.anisotropy = isColour ? 4 : 1;
  texture.needsUpdate = true;
  return texture;
}

async function get(address: string, signal: AbortSignal): Promise<Response> {
  const response = await fetch(address, {
    signal,
    // During development a file is replaced under the same name, so ask for it anew.
    cache: process.env.NODE_ENV === "development" ? "no-cache" : "default",
  });
  if (!response.ok) throw new Error(`${address} answered with ${response.status}.`);
  return response;
}

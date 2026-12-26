import {
  LinearFilter,
  LinearMipmapLinearFilter,
  MirroredRepeatWrapping,
  NoColorSpace,
  SRGBColorSpace,
  Texture,
  type BufferGeometry,
  type Material,
  type Mesh,
  type MeshBasicMaterial,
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
/** What the name of a picture for phones ends with. It has half the size. */
const SMALL = "-small";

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

export interface InsideAssets extends AssetPack {
  /** The print on her hoodie. */
  print: Texture;
}

/** Everything for the first picture: the desk, the laptop and her. */
export async function loadDesk(signal: AbortSignal, small: boolean): Promise<DeskAssets> {
  const light = createLight();
  const size = small ? SMALL : "";

  const [model, avatar, laptop, things, wood, onDesk, onEmptyDesk] = await Promise.all([
    loadModel(`${STORY}/desk.glb`, signal),
    loadModel(AVATAR, signal),
    loadPicture(`laptop${size}`, signal),
    loadPicture(`things${size}`, signal),
    // It is a small one already.
    loadPicture("wood", signal),
    loadPicture(`light${size}`, signal, false),
    loadPicture(`light-empty${size}`, signal, false),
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
    textures: [...pack.textures, ...Object.values(pictures), ...picturesOf(avatar.scene)],
    light,
    avatar,
    screen: model.asset.extras?.screen as Box,
  };
}

/**
 * What comes later: the small worlds of the projects, the inside of the laptop, and the print
 * on her hoodie, because in the first picture the laptop stands in front of it.
 */
export async function loadInside(signal: AbortSignal, small: boolean): Promise<InsideAssets> {
  const names = ["worlds-1", "worlds-2", "inside"];
  const size = small ? SMALL : "";
  const [model, print, ...pictures] = await Promise.all([
    loadModel(`${STORY}/inside.glb`, signal),
    loadPicture(`print${size}`, signal),
    ...names.map((name) => loadPicture(`${name}${size}`, signal)),
  ]);
  const pack = dress(model, Object.fromEntries(names.map((name, index) => [name, pictures[index]])));
  return { ...pack, print, textures: [print, ...pack.textures] };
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

/** The pictures that a file has brought along itself. */
function picturesOf(scene: Object3D): Texture[] {
  const found = new Set<Texture>();
  scene.traverse((object) => {
    const mesh = object as Mesh<BufferGeometry, MeshBasicMaterial>;
    if (mesh.isMesh && mesh.material.map) found.add(mesh.material.map);
  });
  return [...found];
}

/** A picture that the browser unpacks next to the page, so that nothing stops meanwhile. */
async function loadPicture(name: string, signal: AbortSignal, isColour = true): Promise<Texture> {
  const response = await get(`${STORY}/${name}.webp`, signal);
  const bitmap = await createImageBitmap(await response.blob(), {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });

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

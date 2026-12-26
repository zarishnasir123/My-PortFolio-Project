import type { Object3D, Texture } from "three";

import type { Actor } from "./actor";
import { loadDesk, loadInside, type DeskAssets } from "./assets";
import { createBooks } from "./books";
import { Character } from "./character";
import { createDesk } from "./desk";
import { Hoodie } from "./hoodie";
import { fontsAreThere } from "./ink";
import { createInside } from "./inside";
import { Laptop } from "./laptop";
import { createNotebook } from "./notebook";
import { createPlane } from "./plane";

/** Some of the actors, together with the pictures that have to be on the graphics card for them. */
export interface Cast {
  actors: Actor[];
  textures: Texture[];
}

/** The actors of the first picture, and what those that come later need to know of them. */
export interface DeskCast extends Cast {
  desk: DeskAssets;
  laptop: Laptop;
  her: Character;
}

/** The desk with everything on it, the laptop and her. */
export async function loadDeskCast(signal: AbortSignal, small: boolean): Promise<DeskCast> {
  const [desk] = await Promise.all([loadDesk(signal, small), fontsAreThere()]);
  const laptop = new Laptop(desk);
  const her = new Character(desk);
  return {
    desk,
    laptop,
    her,
    // The desk goes first, because it sets the light for all others.
    actors: [
      createDesk(desk),
      laptop,
      her,
      createBooks(desk),
      createNotebook(desk),
      createPlane(desk),
    ],
    textures: desk.textures,
  };
}

/** Everybody else. */
export async function loadInsideCast(
  { desk, laptop, her }: DeskCast,
  signal: AbortSignal,
  small: boolean,
): Promise<Cast> {
  const inside = await loadInside(signal, small);
  return {
    actors: [new Hoodie(inside.print, her), ...createInside(inside, desk, laptop)],
    textures: inside.textures,
  };
}

/** All objects that an actor puts on the stage. */
export function objectsOf({ object }: Actor): Object3D[] {
  return Array.isArray(object) ? object : [object];
}

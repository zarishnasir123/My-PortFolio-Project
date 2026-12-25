import type { Actor } from "./actor";
import type { AssetPack, DeskAssets } from "./assets";
import { createCity } from "./city";
import { createCourt } from "./court";
import { createLayers } from "./layers";
import type { Laptop } from "./laptop";
import { createShelf } from "./shelf";
import { createWorkflow } from "./workflow";

/** The actors of the second file: the small worlds, and the layers inside the laptop. */
export function createInside(pack: AssetPack, { light }: DeskAssets, laptop: Laptop): Actor[] {
  return [
    createCity(pack, laptop),
    createWorkflow(pack, laptop),
    createShelf(pack, laptop),
    createCourt(pack, laptop),
    createLayers(pack, laptop, light),
  ];
}

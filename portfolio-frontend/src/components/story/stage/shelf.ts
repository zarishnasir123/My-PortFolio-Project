import { land, mix, smooth } from "@/lib/animation/math";

import { grow, type Actor } from "./actor";
import type { AssetPack } from "./assets";
import type { Laptop } from "./laptop";
import { createWorld, onLaptop } from "./world";

const RIBBONS = 5;
/** Every ribbon starts this much later than the one before it, in seconds. */
const PAUSE = 0.85;

/** BookMark: ribbons come down into the books, and the sign says when something is shared. */
export function createShelf(pack: AssetPack, laptop: Laptop): Actor {
  const sign = onLaptop(pack.part("Sign"));
  const ribbons = Array.from({ length: RIBBONS }, (_, index) => {
    const ribbon = onLaptop(pack.part(`Ribbon_${index + 1}`));
    return { ribbon, place: ribbon.position.clone() };
  });

  return createWorld(pack, laptop, {
    id: "shelf",
    picture: "worlds-2",
    plate: "ShelfPlate",
    scenery: "Shelf",
    length: 10.5,
    steps: [
      [0, 1.1],
      [1.1, 1.95],
      [1.95, 2.8],
      [2.8, 4.9],
      [5.1, 6.6],
    ],
    actors: [sign, ...ribbons.map(({ ribbon }) => ribbon)],
    play(now) {
      const isOver = smooth(now, 9.8, 10.4);
      ribbons.forEach(({ ribbon, place }, index) => {
        const begin = 0.2 + index * PAUSE;
        const fall = smooth(now, begin, begin + 0.95);
        // It swings from side to side on its way down, like a leaf.
        const swing = Math.sin(fall * Math.PI * 2.5) * (1 - fall);
        ribbon.position.set(place.x + swing * 0.035, place.y + mix(0.26, 0, fall), place.z + (1 - fall) * 0.05);
        ribbon.rotation.set((1 - fall) * 0.5, 0, swing * 0.7);
        grow(ribbon, smooth(now, begin, begin + 0.2) * (1 - isOver) * 1.15);
      });

      sign.rotation.y = (1 - land(now, 5.2, 6.4)) * Math.PI * 1.5;
      grow(sign, land(now, 5.2, 6) * (1 - isOver));
    },
  });
}

import { clamp, land, mix, smooth } from "@/lib/animation/math";

import { grow, type Actor } from "./actor";
import type { AssetPack } from "./assets";
import type { Laptop } from "./laptop";
import { createWorld, onLaptop } from "./world";

const PAPERS = 3;
/** Half of the beam of the scales. The pans hang at its ends. */
const BEAM = 0.074;
/** When the gavel hits, in seconds. */
const KNOCKS = [6, 6.55, 7.1];

/** LawFlow: the papers of a case come in, the scales find their balance, the gavel falls. */
export function createCourt(pack: AssetPack, laptop: Laptop): Actor {
  const gavel = onLaptop(pack.part("Gavel"));
  const beam = onLaptop(pack.part("Beam"));
  const pans = [onLaptop(pack.part("PanLeft")), onLaptop(pack.part("PanRight"))];
  const papers = Array.from({ length: PAPERS }, (_, index) => {
    const paper = onLaptop(pack.part(`Paper_${index + 1}`));
    return { paper, place: paper.position.clone(), turn: paper.rotation.y };
  });
  // Turned around the end of its handle.
  gavel.rotation.order = "YXZ";

  return createWorld(pack, laptop, {
    id: "court",
    picture: "worlds-2",
    plate: "CourtPlate",
    scenery: "Court",
    length: 10.5,
    steps: [
      [0, 0.9],
      [0.9, 1.7],
      [1.7, 2.6],
      [2.6, 5.4],
      [5.6, 7.6],
      [7.6, 8.6],
    ],
    actors: [gavel, beam, ...pans, ...papers.map(({ paper }) => paper)],
    play(now) {
      const isOver = smooth(now, 9.8, 10.4);
      papers.forEach(({ paper, place, turn }, index) => {
        const slide = smooth(now, 0.1 + index * 0.8, 0.9 + index * 0.8);
        paper.position.set(
          place.x + (1 - slide) * 0.02,
          place.y + (1 - slide) * 0.16,
          place.z + (1 - slide) * 0.14,
        );
        paper.rotation.y = turn + (1 - slide) * 0.9;
        grow(paper, smooth(slide, 0, 0.25) * (1 - isOver));
      });

      // The scales swing less and less until both sides weigh the same.
      const swing = Math.max(0, now - 2.6);
      const tilt = Math.sin(swing * 3.4) * 0.26 * Math.exp(-swing * 0.75) * smooth(swing, 0, 0.3);
      beam.rotation.z = tilt;
      pans.forEach((pan, index) => {
        const side = index === 0 ? -1 : 1;
        pan.position.x = beam.position.x + side * BEAM * Math.cos(tilt);
        pan.position.y = beam.position.y + side * BEAM * Math.sin(tilt);
        pan.rotation.z = Math.sin(swing * 3.4 - 0.6) * 0.1 * Math.exp(-swing * 0.75);
      });

      const lifted = smooth(now, 5.5, 5.85) * (1 - smooth(now, 7.1, 7.4));
      const hit = KNOCKS.reduce((nearest, knock) => {
        const since = now - knock;
        // Down fast, up slowly.
        return Math.max(nearest, since < 0 ? clamp(1 + since / 0.12, 0, 1) : 1 - land(since, 0, 0.4));
      }, 0);
      gavel.rotation.z = -mix(0, 0.5, lifted * (1 - hit));
    },
  });
}

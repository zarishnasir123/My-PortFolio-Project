import type { Mesh } from "three";

import { clamp, land, mix, smooth } from "@/lib/animation/math";
import type { Place } from "@/lib/story/path";

import { grow, type Actor } from "./actor";
import type { AssetPack } from "./assets";
import { writing } from "./ink";
import type { Laptop } from "./laptop";
import { inkMaterial } from "./materials";
import { createWorld, GROUND, onLaptop } from "./world";

/** The five stations of a bug in BugNova. */
const STATIONS: readonly { name: string; place: Place }[] = [
  { name: "Triage", place: [-0.256, 0.136] },
  { name: "Development", place: [-0.128, 0.052] },
  { name: "QA", place: [0, 0.136] },
  { name: "Verified", place: [0.128, 0.052] },
  { name: "Release", place: [0.256, 0.136] },
];

/** When the bug sets off to each station, and how long it takes to get there, in seconds. */
const LEAVES = [0, 1.1, 3, 5, 7.6];
const WALK = 1.15;

/** BugNova: a bug goes from station to station. The rocket waits until it is really fixed. */
export function createWorkflow(pack: AssetPack, laptop: Laptop): Actor {
  const bug = onLaptop(pack.part("Bug"));
  const gate = onLaptop(pack.part("Gate"));
  const rocket = onLaptop(pack.part("Rocket"));
  const pad = rocket.position.y;
  const signs = STATIONS.map(({ name }, index) => {
    const sign = onLaptop(pack.part(`Pad_${index + 1}`));
    (sign.children[0] as Mesh).material = inkMaterial(station(name));
    return sign;
  });

  return createWorld(pack, laptop, {
    id: "workflow",
    picture: "worlds-1",
    plate: "WorkflowPlate",
    scenery: "Workflow",
    wave: 0.6,
    length: 12.5,
    steps: [
      [0.4, 2.4],
      [2.4, 2.4],
      [2.4, 2.9],
      [2.9, 4.3],
      [4.9, 6.3],
      [6.4, 11.2],
    ],
    actors: [bug, gate, rocket, ...signs],
    play(now) {
      // The bug walks over the line between two stations and waits on each one.
      const next = LEAVES.findLastIndex((leaves) => now >= leaves);
      const from = STATIONS[Math.max(0, next - 1)].place;
      const to = STATIONS[next].place;
      const share = smooth(now, LEAVES[next], LEAVES[next] + WALK);
      const way = clamp((now - LEAVES[next]) / WALK, 0, 1);
      const steps = way < 1 && next > 0 ? now * 26 : 0;
      bug.position.set(
        mix(from[0], to[0], share),
        GROUND + 0.0135 + Math.abs(Math.sin(steps)) * 0.0035,
        // The line is a gentle curve, the same as the one on the plate.
        mix(from[1], to[1], smooth(share)) + 0.004,
      );
      const slope = next > 0 ? Math.atan2(from[1] - to[1], to[0] - from[0]) : 0;
      bug.rotation.set(0, slope * Math.sin(Math.PI * way) + Math.sin(steps) * 0.08, 0);
      // Released: the bug is gone for good.
      grow(bug, land(now, 0.1, 0.8) * (1 - smooth(now, 8.9, 9.4)) * 1.2);

      gate.rotation.z = (land(now, 6.5, 7.3) * (1 - smooth(now, 11.4, 12.1)) * Math.PI) / 2.3;

      const flight = clamp((now - 9.5) / 1.9, 0, 1);
      const shake = smooth(now, 8.9, 9.5) * (1 - flight);
      rocket.position.y = pad + flight ** 2.4 * 0.62;
      rocket.rotation.z = Math.sin(now * 60) * 0.02 * shake;
      grow(rocket, flight < 1 ? 1 - smooth(flight, 0.8, 1) : land(now, 11.7, 12.4));
    },
  });
}

function station(name: string) {
  return writing(512, 380, ({ write, width, height }) => {
    write(name, width / 2, height * 0.8, {
      font: "text",
      size: 92,
      colour: "#6d2238",
      align: "center",
      most: width * 0.9,
    });
  });
}

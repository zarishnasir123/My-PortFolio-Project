import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  RingGeometry,
  type ShaderMaterial,
} from "three";

import { clamp, land, mix, smooth } from "@/lib/animation/math";
import { Path } from "@/lib/story/path";

import { grow, isThere, type Actor } from "./actor";
import type { AssetPack } from "./assets";
import type { Laptop } from "./laptop";
import { plainMaterial } from "./materials";
import { createWorld, GROUND, onLaptop } from "./world";

/** The way of the delivery along the streets, from the red pin to the green one. */
const ROUTE = new Path(
  [
    [-0.262, 0.064],
    [-0.155, 0.064],
    [-0.155, -0.064],
    [0, -0.064],
    [0, 0.064],
    [0.155, 0.064],
    [0.155, -0.064],
    [0.262, -0.064],
  ],
  0.022,
);

/** The search for a rider goes out in three rings, like in TrackPulse: 3, 6 and 10 km. */
const RINGS = [0.07, 0.13, 0.2];

/** TrackPulse: two pins, the way between them, the search in rings, and the ride. */
export function createCity(pack: AssetPack, laptop: Laptop): Actor {
  const start = onLaptop(pack.part("PinStart"));
  const end = onLaptop(pack.part("PinEnd"));
  const rider = onLaptop(pack.part("Rider"));
  const [groundX, groundZ] = ROUTE.points[0];

  const route = new Mesh(bandGeometry(ROUTE, 0.0105), plainMaterial("#8f2b44"));
  route.position.y = GROUND + 0.0012;

  const rings = RINGS.map((radius) => {
    const ring = new Mesh(new RingGeometry(radius - 0.0045, radius, 72), plainMaterial("#17877f"));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(groundX, GROUND + 0.0055, groundZ);
    return ring;
  });

  const set = (mesh: { material: ShaderMaterial }, name: string, value: number) => {
    mesh.material.uniforms[name].value = value;
  };

  return createWorld(pack, laptop, {
    id: "city",
    picture: "worlds-1",
    plate: "CityPlate",
    scenery: "City",
    wave: 0.6,
    length: 11,
    steps: [
      [0, 0.9],
      [0.9, 2.5],
      [2.5, 2.5],
      [2.5, 5.2],
      [5.2, 5.9],
      [5.9, 5.9],
      [5.9, 7.6],
      [7.6, 9.8],
    ],
    actors: [start, end, rider, route, ...rings],
    play(now) {
      const isOver = smooth(now, 10.4, 11);
      drop(start, land(now, 0.1, 0.8) * (1 - isOver));
      drop(end, land(now, 0.9, 1.6) * (1 - isOver) * (1 + 0.16 * bump(now, 9.2, 9.8)));

      if (isThere(route, smooth(now, 1.2, 1.4) * (1 - isOver))) {
        set(route, "uUntil", smooth(now, 1.2, 2.5));
        set(route, "uOpacity", 0.9 * (1 - isOver));
      }

      rings.forEach((ring, index) => {
        const share = clamp((now - 2.6 - index * 0.72) / 1.1, 0, 1);
        const fades = 1 - smooth(now, 4.5, 5.2);
        if (!isThere(ring, share * fades)) return;
        ring.scale.setScalar(mix(0.2, 1, smooth(share)));
        set(ring, "uOpacity", smooth(share, 0, 0.3) * fades);
      });

      const ride = smooth(now, 6, 9.4);
      const { x, z, heading } = ROUTE.at(ride * 0.93 + 0.035);
      rider.position.set(x, GROUND + Math.abs(Math.sin(now * 17)) * 0.0009, z);
      rider.rotation.y = heading;
      grow(rider, land(now, 5.2, 5.8) * (1 - isOver) * 1.35);
    },
  });
}

/** Lets a pin fall to its place. */
function drop(pin: Parameters<typeof grow>[0], amount: number): void {
  grow(pin, amount * 1.12);
  pin.position.y = GROUND + (1 - clamp(amount, 0, 1)) * 0.12;
}

/** Up and down again between two moments. */
function bump(now: number, from: number, to: number): number {
  return Math.sin(Math.PI * clamp((now - from) / (to - from), 0, 1));
}

/** The way as a flat band. Its texture coordinate runs along it, so that it can be drawn. */
function bandGeometry(path: Path, width: number): BufferGeometry {
  const { corners, shares } = path.band(width);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(corners, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(shares.flatMap((share) => [share, 0]), 2));
  const index: number[] = [];
  for (let at = 0; at + 3 < shares.length; at += 2) index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
  geometry.setIndex(index);
  return geometry;
}

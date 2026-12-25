import { clamp, mix } from "../animation/math.ts";

/** A place on the ground: to the right, and towards the visitor. */
export type Place = readonly [x: number, z: number];

export interface Position {
  x: number;
  z: number;
  /** Where the way leads to at this place, in radians. 0 is to the right. */
  heading: number;
}

/** A way over the ground with rounded corners, for something that moves along it. */
export class Path {
  readonly points: readonly Place[];
  readonly length: number;
  /** How far each point is from the start. */
  private readonly distances: number[] = [0];

  constructor(corners: readonly Place[], radius = 0) {
    this.points = radius > 0 ? roundOff(corners, radius) : corners;
    for (let index = 1; index < this.points.length; index += 1) {
      const [x, z] = this.points[index];
      const [fromX, fromZ] = this.points[index - 1];
      this.distances.push(this.distances[index - 1] + Math.hypot(x - fromX, z - fromZ));
    }
    this.length = this.distances.at(-1) ?? 0;
  }

  /** The place after a share of the way, from 0 to 1. */
  at(share: number): Position {
    const distance = clamp(share, 0, 1) * this.length;
    const next = clamp(
      this.distances.findIndex((from) => from > distance),
      1,
      this.points.length - 1,
    );
    const end = share >= 1 ? this.points.length - 1 : next;
    const [fromX, fromZ] = this.points[end - 1];
    const [x, z] = this.points[end];
    const part = (distance - this.distances[end - 1]) / (this.distances[end] - this.distances[end - 1]);
    return {
      x: mix(fromX, x, clamp(part, 0, 1)),
      z: mix(fromZ, z, clamp(part, 0, 1)),
      heading: Math.atan2(fromZ - z, x - fromX),
    };
  }

  /** A flat band along the way: its corners, and for each of them how far along it is, from 0 to 1. */
  band(width: number): { corners: number[]; shares: number[] } {
    const corners: number[] = [];
    const shares: number[] = [];
    this.points.forEach(([x, z], index) => {
      const [beforeX, beforeZ] = this.points[Math.max(0, index - 1)];
      const [afterX, afterZ] = this.points[Math.min(this.points.length - 1, index + 1)];
      const length = Math.hypot(afterX - beforeX, afterZ - beforeZ);
      const acrossX = (-(afterZ - beforeZ) / length) * (width / 2);
      const acrossZ = ((afterX - beforeX) / length) * (width / 2);
      corners.push(x + acrossX, 0, z + acrossZ, x - acrossX, 0, z - acrossZ);
      const share = this.distances[index] / this.length;
      shares.push(share, share);
    });
    return { corners, shares };
  }
}

const ARC_STEPS = 6;

function roundOff(corners: readonly Place[], radius: number): Place[] {
  return corners.flatMap((corner, index): Place[] => {
    const before = corners[index - 1];
    const after = corners[index + 1];
    if (!before || !after) return [corner];

    const start = towards(corner, before, radius);
    const end = towards(corner, after, radius);
    // A curve that starts and ends on the two sides and is pulled to the corner.
    return Array.from({ length: ARC_STEPS + 1 }, (_, step) => {
      const t = step / ARC_STEPS;
      const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
      return [a * start[0] + b * corner[0] + c * end[0], a * start[1] + b * corner[1] + c * end[1]];
    });
  });
}

function towards([x, z]: Place, [toX, toZ]: Place, most: number): Place {
  const length = Math.hypot(toX - x, toZ - z);
  const share = Math.min(most, length / 2) / length;
  return [mix(x, toX, share), mix(z, toZ, share)];
}

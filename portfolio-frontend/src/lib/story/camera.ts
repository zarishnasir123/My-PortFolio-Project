import { mix } from "../animation/math.ts";

/** A point in the 3D scene: to the right, up, and towards the visitor. */
export type Point = readonly [x: number, y: number, z: number];

/** How the camera looks at the desk. */
export interface Shot {
  /** What it looks at. */
  point: Point;
  /** From which side, in degrees. 0 is straight from the front, positive is further right. */
  yaw: number;
  /** From how high, in degrees. */
  pitch: number;
  distance: number;
  /** Where the point is in the window, from 0 to 1, counted from the left and from the top. */
  left: number;
  top: number;
  /** How many pixels one unit has at the point. */
  scale: number;
}

/**
 * A shot for windows of every size. One unit takes this share of the width, or of the height
 * of the room that the picture has. "Top" is counted in that room too.
 */
export interface ShotPlan extends Omit<Shot, "scale"> {
  ofHeight: number;
  ofWidth: number;
}

/** The part of the window that has no text in it, in pixels from the top. */
export interface Room {
  top: number;
  bottom: number;
}

/** The camera moves back a little on a long way, so that the visitor sees where it goes. */
const PULL_BACK = 0.16;
const MOST_PULL_BACK = 0.3;

export function fitShot(
  { ofHeight, ofWidth, top, ...shot }: ShotPlan,
  width: number,
  height: number,
  room: Room = { top: 0, bottom: height },
): Shot {
  const free = room.bottom - room.top;
  return {
    ...shot,
    top: (room.top + top * free) / height,
    scale: Math.min(ofHeight * free, ofWidth * width),
  };
}

/** The shot on the way from one to another. A share of 0 is the first one, 1 the second. */
export function mixShots(from: Shot, to: Shot, share: number): Shot {
  const between = (key: Exclude<keyof Shot, "point">) => mix(from[key], to[key], share);
  const way = Math.hypot(...from.point.map((value, axis) => to.point[axis] - value));
  const back = Math.min(MOST_PULL_BACK, way * PULL_BACK) * Math.sin(Math.PI * share);

  return {
    point: [
      mix(from.point[0], to.point[0], share),
      mix(from.point[1], to.point[1], share),
      mix(from.point[2], to.point[2], share),
    ],
    yaw: between("yaw"),
    pitch: between("pitch"),
    distance: between("distance"),
    left: between("left"),
    top: between("top"),
    // Zooming looks even when the size grows by the same factor in the same time.
    scale: Math.exp(mix(Math.log(from.scale), Math.log(to.scale), share)) * (1 - back),
  };
}

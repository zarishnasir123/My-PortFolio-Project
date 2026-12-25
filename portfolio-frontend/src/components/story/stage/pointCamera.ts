import { MathUtils, Matrix4, Vector3, Vector4, type Object3D, type PerspectiveCamera } from "three";

import type { StoryEngine } from "@/lib/story/engine";

import type { Box } from "./assets";

/** The camera, and the size of the window that it draws into, in pixels. */
export interface View {
  camera: PerspectiveCamera;
  width: number;
  height: number;
}

const NEAR = 0.4;
const FAR = 14;

/** How far the camera goes with the mouse and with the page while the story rests, in degrees. */
const LEAN = { yaw: 2.6, pitch: 1.5 };
const DRIFT = 5;

/**
 * Points the camera so that a certain point of the desk is at a certain place in the
 * window, at a certain size. A usual camera always has its target in the middle, but here
 * the other half of the window belongs to the text.
 */
export function pointCamera({ camera, width, height }: View, story: StoryEngine): void {
  const { point, yaw, pitch, distance, left, top, scale } = story.shot;
  const side = MathUtils.degToRad(yaw + story.lean.x * LEAN.yaw - story.drift * DRIFT);
  const up = MathUtils.degToRad(pitch - story.lean.y * LEAN.pitch);

  camera.position.set(
    point[0] + Math.sin(side) * Math.cos(up) * distance,
    point[1] + Math.sin(up) * distance,
    point[2] + Math.cos(side) * Math.cos(up) * distance,
  );
  camera.lookAt(...point);
  camera.updateMatrixWorld();

  // How much of the scene one pixel is, on a pane of glass right in front of the camera.
  const pixel = NEAR / (scale * distance);
  const x = left * story.viewport.width;
  const y = top * story.viewport.height;
  camera.projectionMatrix.makePerspective(
    -x * pixel,
    (width - x) * pixel,
    y * pixel,
    (y - height) * pixel,
    NEAR,
    FAR,
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

const matrix = new Matrix4();
const corner = new Vector4();

/**
 * Lays a piece of the page exactly onto the screen of the laptop, by giving it the same
 * perspective. Returns false when the screen looks the other way.
 */
export function layOnScreen(
  element: HTMLElement,
  lid: Object3D,
  [low, high]: Box,
  { camera, width, height }: View,
): boolean {
  matrix.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(lid.matrixWorld);

  // The screen starts at its top left corner, and each step across and down is one pixel
  // of the element.
  const start = inWindow(corner.set(high[0], low[1], low[2], 1));
  const across = inWindow(corner.set((low[0] - high[0]) / element.offsetWidth, 0, 0, 0));
  const down = inWindow(corner.set(0, 0, (high[2] - low[2]) / element.offsetHeight, 0));

  function inWindow(point: Vector4) {
    const { x, y, w } = point.applyMatrix4(matrix);
    return { x: ((x + w) / 2) * width, y: ((w - y) / 2) * height, w };
  }

  const size = start.w;
  const looksAtUs = across.x * down.y - across.y * down.x > 0 && size > 0;
  if (looksAtUs) {
    const column = ({ x, y, w }: { x: number; y: number; w: number }) =>
      `${(x / size).toFixed(6)},${(y / size).toFixed(6)},0,${(w / size).toFixed(9)}`;
    element.style.transform = `matrix3d(${column(across)},${column(down)},0,0,1,0,${column(start)})`;
  }
  return looksAtUs;
}

const place = new Vector3();

/** Where a point of the scene is in the window, in pixels. */
export function inPixels(point: Vector3, { camera, width, height }: View): { x: number; y: number } {
  place.copy(point).project(camera);
  return { x: ((place.x + 1) / 2) * width, y: ((1 - place.y) / 2) * height };
}

/** The other way round: the point of the scene behind a pixel, this far away from the camera. */
export function fromPixels(
  { x, y }: { x: number; y: number },
  distance: number,
  { camera, width, height }: View,
): Vector3 {
  const point = new Vector3((2 * x) / width - 1, 1 - (2 * y) / height, 0).unproject(camera);
  return point.sub(camera.position).setLength(distance).add(camera.position);
}

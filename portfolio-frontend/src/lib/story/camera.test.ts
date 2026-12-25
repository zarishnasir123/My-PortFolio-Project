import assert from "node:assert/strict";
import { test } from "node:test";

import { fitShot, mixShots, type Shot } from "./camera.ts";

const FRONT: Shot = { point: [0, 0, 0], yaw: 0, pitch: 4, distance: 3, left: 0.5, top: 0.8, scale: 200 };
const SIDE: Shot = { point: [2, 0, 0], yaw: 20, pitch: 12, distance: 2, left: 0.3, top: 0.6, scale: 800 };

test("a mixed shot starts at the first one and ends at the second", () => {
  const start = mixShots(FRONT, SIDE, 0);
  const end = mixShots(FRONT, SIDE, 1);
  assert.deepEqual(start.point, FRONT.point);
  assert.deepEqual(end.point, SIDE.point);
  assert.ok(Math.abs(start.scale - FRONT.scale) < 1e-6);
  assert.ok(Math.abs(end.scale - SIDE.scale) < 1e-6);
});

test("the camera moves back on the way, but not without a way", () => {
  assert.ok(mixShots(FRONT, SIDE, 0.5).scale < 400);
  const near: Shot = { ...FRONT, scale: 800 };
  assert.ok(Math.abs(mixShots(FRONT, near, 0.5).scale - 400) < 1e-6);
});

test("a shot fits into narrow and into low windows", () => {
  const plan = { ...FRONT, ofHeight: 0.5, ofWidth: 0.25 };
  assert.equal(fitShot(plan, 1600, 600).scale, 300);
  assert.equal(fitShot(plan, 800, 1200).scale, 200);
});

test("with less room the shot gets smaller and moves into the room", () => {
  const plan = { ...FRONT, top: 0.5, ofHeight: 0.5, ofWidth: 1 };
  const { scale, top } = fitShot(plan, 400, 800, { top: 100, bottom: 500 });
  assert.equal(scale, 200);
  assert.equal(top * 800, 300);
});

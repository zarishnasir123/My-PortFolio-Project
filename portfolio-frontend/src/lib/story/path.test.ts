import assert from "node:assert/strict";
import { test } from "node:test";

import { Path } from "./path.ts";

const corner = new Path([
  [0, 0],
  [1, 0],
  [1, 1],
]);

test("a way is as long as its parts, and starts and ends at its ends", () => {
  assert.equal(corner.length, 2);
  assert.deepEqual([corner.at(0).x, corner.at(0).z], [0, 0]);
  assert.deepEqual([corner.at(1).x, corner.at(1).z], [1, 1]);
  assert.deepEqual([corner.at(-1).x, corner.at(5).z], [0, 1]);
});

test("half of the way is half of its length", () => {
  const { x, z } = corner.at(0.25);
  assert.deepEqual([x, z], [0.5, 0]);
});

test("the heading says where the way leads to", () => {
  assert.equal(corner.at(0.25).heading, 0);
  // Towards the visitor is a turn to the right, which is negative around the upright axis.
  assert.equal(corner.at(0.75).heading, -Math.PI / 2);
});

test("a rounded corner is shorter, and the heading changes in small steps", () => {
  const round = new Path([[0, 0], [1, 0], [1, 1]], 0.3);
  assert.ok(round.length < 2 && round.length > 1.7);
  let before = round.at(0).heading;
  for (let share = 0.01; share <= 1; share += 0.01) {
    const { heading } = round.at(share);
    assert.ok(Math.abs(heading - before) < 0.4, `a turn of ${heading - before} at ${share}`);
    before = heading;
  }
});

test("a band has two corners for every point, as far apart as it is wide", () => {
  const { corners, shares } = corner.band(0.2);
  assert.equal(corners.length, 3 * 2 * 3);
  assert.equal(shares.length, 6);
  assert.equal(shares[0], 0);
  assert.equal(shares.at(-1), 1);
  assert.ok(Math.abs(Math.abs(corners[2] - corners[5]) - 0.2) < 1e-9);
});

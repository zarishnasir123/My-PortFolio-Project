import assert from "node:assert/strict";
import { test } from "node:test";

import { SYSTEMS } from "../content/systems.ts";
import { drawRequestLine } from "./request-line.ts";

const SIZE = { width: 400, height: 300, radius: 10 };

test("every step sits in the middle of its column and its row", () => {
  const { points } = drawRequestLine([0, 2, 1], 3, { ...SIZE, width: 300 });
  assert.deepEqual(points, [
    { x: 50, y: 50 },
    { x: 150, y: 250 },
    { x: 250, y: 150 },
  ]);
});

test("the line goes across first and then down or up, around a corner", () => {
  const { path } = drawRequestLine([0, 1, 0], 2, { width: 300, height: 200, radius: 10 });
  assert.equal(path, "M50 50H140A10 10 0 0 1 150 60V150H240A10 10 0 0 0 250 140V50");
});

test("two steps in the same row are joined by a straight line", () => {
  const { path, stops } = drawRequestLine([1, 1], 2, { width: 200, height: 100, radius: 10 });
  assert.equal(path, "M50 75H150");
  assert.deepEqual(stops, [0, 1]);
});

test("the stops grow from 0 to 1", () => {
  const { stops } = drawRequestLine([0, 1, 2, 0], 3, SIZE);
  assert.equal(stops[0], 0);
  assert.equal(stops.at(-1), 1);
  stops.slice(1).forEach((stop, index) => assert.ok(stop > stops[index]));
});

test("a corner never gets larger than the room for it", () => {
  const { path } = drawRequestLine([0, 1], 2, { width: 20, height: 20, radius: 50 });
  assert.equal(path, "M5 5H5A10 10 0 0 1 15 15V15");
});

test("every step of the real systems belongs to one of its parts", () => {
  for (const [slug, { lanes, steps }] of Object.entries(SYSTEMS)) {
    assert.ok(steps.length > 1, slug);
    for (const { lane } of steps) assert.ok(lanes[lane] !== undefined, `${slug}: lane ${lane}`);
    // A part that is never visited would be an empty row.
    assert.equal(new Set(steps.map(({ lane }) => lane)).size, lanes.length, slug);
  }
});

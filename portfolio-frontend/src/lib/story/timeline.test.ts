import assert from "node:assert/strict";
import { test } from "node:test";

import { evenPlaceAt, placeAt, presence, restsOf, scrollFor, valueAt } from "./timeline.ts";

/** A window of 1000 pixels: a hero, a section with four steps and a last one. */
const RESTS = restsOf([
  { start: 0, end: 400, steps: 1 },
  { start: 1400, end: 3400, steps: 4 },
  { start: 4400, end: 5000, steps: 1 },
]);

test("every step gets one stop, in the order of the page", () => {
  assert.equal(RESTS.length, 6);
  for (const [index, { from, to }] of RESTS.entries()) {
    assert.ok(from < to);
    if (index > 0) assert.ok(from > RESTS[index - 1].to);
  }
});

test("a section rests from its first pixel to its last one", () => {
  assert.equal(RESTS[1].from, 1400);
  assert.equal(RESTS[4].to, 3400);
});

test("the story stands still while it rests", () => {
  assert.equal(placeAt(RESTS, 1400), 1);
  assert.equal(placeAt(RESTS, 1700), 1);
  assert.equal(placeAt(RESTS, 4700), 5);
});

test("half way between two stops is half way in the story", () => {
  assert.equal(placeAt(RESTS, 900), 0.5);
});

test("the place never goes back while the page scrolls down", () => {
  let place = 0;
  let even = 0;
  for (let scroll = -200; scroll < 6000; scroll += 7) {
    assert.ok(placeAt(RESTS, scroll) >= place);
    assert.ok(evenPlaceAt(RESTS, scroll) >= even);
    place = placeAt(RESTS, scroll);
    even = evenPlaceAt(RESTS, scroll);
  }
  assert.equal(place, 5);
  assert.equal(even, 5);
});

test("the way without rests is never more than a stop away", () => {
  for (let scroll = 0; scroll < 5000; scroll += 7) {
    assert.ok(Math.abs(evenPlaceAt(RESTS, scroll) - placeAt(RESTS, scroll)) <= 0.51);
  }
});

test("scrolling to a stop leads to that stop", () => {
  RESTS.forEach((_, stop) => assert.equal(placeAt(RESTS, scrollFor(RESTS, stop)), stop));
});

test("only one text is there when two of them share a place", () => {
  assert.equal(presence(2, 2, 0.5), 1);
  assert.equal(presence(2.5, 2, 0.5), 0);
  assert.equal(presence(2.5, 3, 0.5), 0);
  assert.ok(presence(2.2, 2, 0.5) > 0);
});

test("a value is mixed from the two stops around the place", () => {
  assert.equal(valueAt([1, 3, 5], 0.5), 2);
  assert.equal(valueAt([1, 3, 5], 2), 5);
  assert.equal(valueAt([1, 3, 5], 9), 5);
  assert.equal(valueAt([1, 3, 5], -1), 1);
});

test("an empty page has no place to go", () => {
  assert.equal(placeAt([], 300), 0);
  assert.equal(evenPlaceAt([], 300), 0);
});

import assert from "node:assert/strict";
import { test } from "node:test";

import { land, smooth } from "./math.ts";
import { follow, settle, type Follower } from "./spring.ts";

test("smooth and land start at 0 and end at 1", () => {
  for (const ease of [smooth, land]) {
    assert.equal(ease(-3), 0);
    assert.equal(ease(0), 0);
    assert.equal(ease(1), 1);
    assert.equal(ease(7), 1);
    assert.equal(ease(5, 5, 9), 0);
    assert.equal(ease(9, 5, 9), 1);
  }
});

test("smooth never leaves its range, and land goes a little too far", () => {
  const steps = Array.from({ length: 101 }, (_, index) => index / 100);
  assert.ok(Math.max(...steps.map((step) => smooth(step))) <= 1);
  const highest = Math.max(...steps.map((step) => land(step)));
  assert.ok(highest > 1.02 && highest < 1.12);
});

test("a follower arrives without going too far, at any number of frames per second", () => {
  const run = (frames: number) => {
    const follower: Follower = { value: 0, speed: 0 };
    let highest = 0;
    for (let frame = 0; frame < frames; frame += 1) {
      follow(follower, 1, 0.3, 1 / frames);
      highest = Math.max(highest, follower.value);
    }
    assert.ok(highest <= 1);
    return follower.value;
  };
  assert.ok(run(60) > 0.98);
  assert.ok(Math.abs(run(60) - run(144)) < 1e-9);
});

test("a follower sets off gently", () => {
  const follower: Follower = { value: 0, speed: 0 };
  follow(follower, 10, 0.34, 1 / 60);
  const firstStep = follower.value;
  follow(follower, 10, 0.34, 1 / 60);
  assert.ok(firstStep < follower.value - firstStep, "the first step is the smaller one");
});

test("settling stops the movement", () => {
  const follower: Follower = { value: 3, speed: 8 };
  settle(follower, 1);
  assert.deepEqual(follower, { value: 1, speed: 0 });
});

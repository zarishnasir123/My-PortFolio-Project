import assert from "node:assert/strict";
import { test } from "node:test";

import { Cat } from "./cat.ts";

type Point = { x: number; y: number };

const FRAME = 1 / 60;

/** Always the same "random" numbers, so that a test does the same every time. */
function numbers(seed = 7): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Lets some seconds pass. The cursor may stand still, or move with the time. */
function run(
  cat: Cat,
  seconds: number,
  cursor: Point | null | ((time: number) => Point) = null,
  check: () => void = () => {},
) {
  for (let frame = 0; frame < seconds / FRAME; frame += 1) {
    cat.step(FRAME, typeof cursor === "function" ? cursor(frame * FRAME) : cursor);
    check();
  }
}

/** The number of its answer, if there is one at this moment. */
const said = (cat: Cat) => cat.answer?.status;

/** Somebody who rubs the head of the cat, so many times back and forth in a second. */
const rub = (speed: number) => (time: number) => ({ x: Math.sin(time * speed * 2 * Math.PI) * 0.12, y: 0 });

test("its eyes follow the cursor and never leave their holes", () => {
  const cat = new Cat(numbers());
  run(cat, 1, (time) => ({ x: -3, y: time * 0.2 }));
  assert.ok(cat.pose.lookX < -0.9);
  run(cat, 1, (time) => ({ x: 3, y: -time * 0.2 }), () => {
    const { lookX, lookY } = cat.pose;
    assert.ok(Math.hypot(lookX, lookY) < 1.05);
  });
  assert.ok(cat.pose.lookX > 0.9);
});

test("it looks bored, and opens its eyes for a cursor that comes close", () => {
  const cat = new Cat(() => 0.99);
  run(cat, 2);
  const { lids, pupils } = cat.pose;
  assert.ok(lids > 0.3 && lids < 0.4);
  run(cat, 1.5, (time) => ({ x: 0.1 + time * 0.02, y: -0.2 }));
  assert.ok(cat.pose.lids < 0.1, "wide open");
  assert.ok(cat.pose.pupils > pupils + 0.2, "with large pupils");
});

test("a pet makes it happy for a while, and the word turns there and back", () => {
  const cat = new Cat(numbers());
  run(cat, 1);
  cat.pet();
  assert.deepEqual(cat.answer, { status: 200, body: { pets: 1, mood: "purrfect" } });
  run(cat, 1.5);
  assert.ok(cat.pose.happy > 0.99);
  assert.equal(cat.pose.word, 1);
  run(cat, 4);
  assert.ok(cat.pose.happy < 0.01);
  assert.equal(cat.pose.word, 0);
  assert.equal(cat.answer, null, "and the answer does not stay for ever");
});

test("too many pets are refused, until some time has passed", () => {
  const cat = new Cat(numbers());
  for (let count = 0; count < 5; count += 1) {
    cat.pet();
    run(cat, 0.2);
    assert.equal(cat.answer?.status, 200);
  }
  cat.pet();
  assert.deepEqual(cat.answer, {
    status: 429,
    body: { detail: "Request was throttled. Expected available in 6 seconds." },
  });
  run(cat, 1);
  assert.ok(cat.pose.happy < 0.1 && cat.pose.lids > 0.4 && cat.pose.slope < -0.2, "it is cross");

  run(cat, 4.5);
  cat.pet();
  assert.deepEqual(cat.answer?.body, { detail: "Request was throttled. Expected available in 1 second." });
  run(cat, 1);
  cat.pet();
  assert.deepEqual(cat.answer, { status: 200, body: { pets: 6, mood: "purrfect" } });
});

test("a cat that is cross looks away from the cursor", () => {
  const cat = new Cat(numbers());
  for (let count = 0; count < 6; count += 1) cat.pet();
  run(cat, 1, (time) => ({ x: -0.4 - time * 0.02, y: 0 }));
  assert.ok(cat.pose.lookX > 0.7);
});

test("whoever goes back and forth over it strokes it", () => {
  const cat = new Cat(numbers());
  run(cat, 0.3, (time) => ({ x: time * 2 - 0.3, y: 0 }));
  assert.equal(said(cat), undefined, "a cursor that only passes does not");
  run(cat, 1.4, rub(2));
  assert.equal(said(cat), 200);
});

test("whoever goes on stroking keeps it happy, and is never refused", () => {
  const cat = new Cat(numbers());
  run(cat, 2, rub(3));
  run(cat, 30, rub(3), () => {
    assert.equal(cat.answer?.status, 200);
    assert.ok(cat.pose.happy > 0.9);
  });
});

test("a cursor beside the cat does not stroke it", () => {
  const cat = new Cat(numbers());
  run(cat, 4, (time) => ({ ...rub(3)(time), y: 0.5 }));
  assert.equal(cat.answer, null);
});

test("it falls asleep when nothing moves, and wakes up again", () => {
  const cat = new Cat(numbers());
  run(cat, 5, (time) => ({ x: -1 + time * 0.05, y: 0 }));
  run(cat, 50, { x: -0.75, y: 0 });
  assert.ok(cat.pose.lids > 0.98);
  run(cat, 1, (time) => ({ x: -0.75 + time * 0.1, y: 0 }));
  assert.ok(cat.pose.lids < 0.5);
});

test("it wakes up for somebody who comes, also on a phone", () => {
  const cat = new Cat(() => 0.99);
  run(cat, 60);
  assert.ok(cat.pose.lids > 0.98);
  cat.wake();
  run(cat, 1);
  assert.ok(cat.pose.lids < 0.5);
});

test("without a cursor it looks around and blinks, but looks ahead a good part of the time", () => {
  const cat = new Cat(numbers());
  let ahead = 0;
  let frames = 0;
  let closed = 0;
  run(cat, 38, null, () => {
    frames += 1;
    if (Math.abs(cat.pose.lookX) < 0.1) ahead += 1;
    if (cat.pose.lids > 0.9) closed += 1;
  });
  assert.ok(ahead / frames > 0.4 && ahead / frames < 0.95);
  assert.ok(closed > 0 && closed / frames < 0.1);
});

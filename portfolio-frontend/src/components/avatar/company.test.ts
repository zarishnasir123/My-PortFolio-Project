import assert from "node:assert/strict";
import { test } from "node:test";

import { Company, type Look, type Offset } from "./company.ts";
import { gazeTowards } from "./motion.ts";

const FRAME = 1 / 60;

/** Always the same "random" numbers, so that a test does the same every time. */
function numbers(seed = 11): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const towards = ({ x, y }: Offset) => gazeTowards(x, y, 1.05);

/** Lets some seconds pass, with a cursor that may move, and hands every look to a check. */
function run(
  company: Company,
  seconds: number,
  cursor: Offset | null | ((time: number) => Offset),
  check: (look: Look, time: number) => void = () => {},
) {
  for (let frame = 0; frame < seconds / FRAME; frame += 1) {
    const time = frame * FRAME;
    const at = typeof cursor === "function" ? cursor(time) : cursor;
    check(company.step(FRAME, at, at ? towards(at) : { yaw: 0, pitch: 0 }), time);
  }
}

/** Whether she looks at the visitor, apart from the small movements that every eye makes. */
const atVisitor = ({ gaze }: Look) => Math.hypot(gaze.yaw, gaze.pitch) < 3;

/** The share of the time that she looks at the visitor, and the longest time that she does not. */
function contact(company: Company, seconds: number, cursor: Offset | null | ((time: number) => Offset)) {
  let frames = 0;
  let together = 0;
  let away = 0;
  let longest = 0;
  run(company, seconds, cursor, (look) => {
    frames += 1;
    if (atVisitor(look)) {
      together += 1;
      away = 0;
    } else {
      away += FRAME;
      longest = Math.max(longest, away);
    }
  });
  return { share: together / frames, longest };
}

test("a cursor that lies at the edge of the window does not catch her eyes", () => {
  for (const x of [-2.6, 0.78]) {
    const { share, longest } = contact(new Company(numbers()), 120, { x, y: 0.1 });
    assert.ok(share > 0.6 && share < 0.97, `she looks at the visitor for ${share} of the time`);
    assert.ok(longest < 2.5, `and never away for ${longest} s`);
  }
});

test("somebody who reads with the mouse gets a glance now and then, and no stare", () => {
  const reading = (time: number) => ({ x: -2 + Math.sin(time * 1.7) * 0.5, y: 0.3 + time * 0.004 });
  const { share, longest } = contact(new Company(numbers(5)), 120, reading);
  assert.ok(share > 0.6);
  assert.ok(longest < 2.5);
});

test("no look of her own is an extreme one", () => {
  const far = (time: number) => ({ x: Math.sin(time) * 3, y: -0.9 });
  const company = new Company(numbers(3));
  run(company, 60, far, ({ gaze }, time) => {
    const x = Math.abs(far(time).x);
    if (x > 0.7) assert.ok(Math.abs(gaze.yaw) <= 17 && Math.abs(gaze.pitch) <= 14);
  });
});

test("she notices a cursor that starts to move far away", () => {
  const company = new Company(() => 0.5);
  run(company, 4, { x: -2, y: 0 });
  let least = 0;
  run(company, 0.5, (time) => ({ x: -2 - time, y: 0 }), ({ gaze }) => {
    least = Math.min(least, gaze.yaw);
  });
  assert.equal(least, -13);
});

test("a cursor that comes to her has her attention, but not for ever", () => {
  const company = new Company(numbers());
  const near = (time: number) => ({ x: 0.25 + Math.sin(time * 2) * 0.1, y: 0.1 });
  run(company, 3, near, ({ gaze }, time) => {
    if (time > 0.1) assert.ok(Math.abs(gaze.yaw - towards(near(time)).yaw) < 0.6);
  });
  let distance = 0;
  run(company, 9, near);
  run(company, 1, near, ({ gaze }, time) => {
    distance = Math.max(distance, Math.abs(gaze.yaw - towards(near(time)).yaw));
  });
  assert.ok(distance > 4);
});

test("a cursor that lies still next to her loses her attention", () => {
  const company = new Company(() => 0.9);
  run(company, 1, (time) => ({ x: 0.2 + time * 0.1, y: 0 }));
  const { share } = contact(company, 60, { x: 0.3, y: 0 });
  assert.ok(share > 0.75);
});

test("when somebody pets the cat she looks down at it, and then smiles at them", () => {
  const company = new Company(numbers());
  const onCat = { x: 0, y: 0.93 };
  run(company, 2, onCat);
  company.enjoy();
  run(company, 0.8, onCat, ({ gaze, smile }) => {
    assert.ok(gaze.pitch > 20 && smile);
  });
  run(company, 0.3, onCat);
  run(company, 1.8, onCat, (look) => {
    assert.ok(atVisitor(look) && look.smile);
  });
});

test("she looks up from her laptop when the visitor comes", () => {
  const company = new Company(numbers());
  company.welcome();
  run(company, 0.6, { x: -2, y: 0 }, ({ gaze }) => assert.equal(gaze.yaw, -15));
  run(company, 0.2, { x: -2, y: 0 });
  run(company, 2.5, { x: -2, y: 0 }, (look) => assert.ok(atVisitor(look) && look.smile));
});

test("on a phone there is no cursor, and she still lives", () => {
  const { share, longest } = contact(new Company(numbers(23)), 120, null);
  assert.ok(share > 0.6 && share < 0.97);
  assert.ok(longest < 2.5);
});

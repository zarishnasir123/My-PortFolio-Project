import assert from "node:assert/strict";
import { test } from "node:test";

import { mixIslands, writeCues, type Step } from "./script.ts";

const STEPS: Step[] = [
  { beat: "home", subject: "" },
  { beat: "about", subject: "" },
  { beat: "projects", subject: "" },
  { beat: "projects", subject: "trackpulse" },
  { beat: "projects", subject: "something-new" },
  { beat: "skills", subject: "Backend" },
  { beat: "journey", subject: "The degree" },
  { beat: "journey", subject: "This portfolio" },
  { beat: "approach", subject: "Understand" },
  { beat: "contact", subject: "" },
];
const CUES = writeCues(STEPS);

test("every step of the page has a cue, counted in its own section", () => {
  assert.equal(CUES.length, STEPS.length);
  assert.deepEqual(
    CUES.map(({ step }) => step),
    [0, 0, 0, 1, 2, 0, 0, 1, 0, 0],
  );
});

test("a project without a world of its own still has a picture", () => {
  assert.equal(CUES[3].world, "city");
  assert.equal(CUES[4].world, null);
  assert.equal(CUES[4].laptop, 2);
});

test("the text of a project is on the other side than the one before", () => {
  assert.ok(CUES[3].wide.left < 0.5);
  assert.ok(CUES[4].wide.left > 0.5);
});

test("she sits at the desk at the start, and whoever writes to her has it for themselves", () => {
  assert.deepEqual(
    CUES.filter(({ seated }) => seated === 1).map(({ beat }) => beat),
    ["home", "about"],
  );
});

test("the journey puts one book after the other on the pile, and the cap with the last one", () => {
  assert.equal(CUES[6].books, 1);
  assert.equal(CUES[7].books, Infinity);
});

test("nothing is in the notebook before its section, and what is written stays after it", () => {
  assert.equal(CUES[7].lines, 0);
  assert.equal(CUES[8].lines, 1);
  assert.equal(CUES[9].lines, Infinity);
});

test("on the way the desk is there from the old place to the new one", () => {
  const from = { x: -1, z: 0.7, width: 0.5, depth: 0.5 };
  const to = { x: 1, z: 0.7, width: 0.5, depth: 0.5 };
  assert.deepEqual(mixIslands(from, to, 0), from);
  assert.deepEqual(mixIslands(from, to, 1), to);

  const halfway = mixIslands(from, to, 0.5);
  assert.ok(halfway.x - halfway.width <= -1.5);
  assert.ok(halfway.x + halfway.width >= 1.5);
});

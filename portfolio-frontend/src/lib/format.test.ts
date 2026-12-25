import assert from "node:assert/strict";
import { test } from "node:test";

import { count, dateAndTime, duration, nameList, shorten, shortUrl, yearRange } from "./format.ts";

test("a list of names stops at the limit", () => {
  const items = [{ name: "Django" }, { name: "REST APIs" }, { name: "Express" }];
  assert.equal(nameList(items, 2), "Django, REST APIs");
  assert.equal(nameList([], 2), "");
});

test("a range of years", () => {
  assert.equal(yearRange(2022, 2026), "2022 – 2026");
  assert.equal(yearRange(2024, 2024), "2024");
});

test("an amount of things", () => {
  assert.equal(count(1, "draft"), "1 draft");
  assert.equal(count(0, "draft"), "0 drafts");
});

test("a moment in the time of Pakistan", () => {
  assert.equal(dateAndTime("2026-12-25T21:30:00Z"), "26 Dec 2026, 02:30");
});

test("an address in its short form", () => {
  assert.equal(shortUrl("https://www.linkedin.com/in/someone/"), "linkedin.com/in/someone");
  assert.equal(shortUrl("https://github.com/someone"), "github.com/someone");
});

test("a long text ends after a sentence, or at least after a word", () => {
  assert.equal(shorten("One is short. Two is longer than that.", 40), "One is short. Two is longer than that.");
  assert.equal(shorten("One is short. Two is longer than that.", 30), "One is short.");
  assert.equal(shorten("Version 3.6 has no end here at all", 20), "Version 3.6 has no …");
});

test("a waiting time is rounded up", () => {
  assert.equal(duration(0), "1 second");
  assert.equal(duration(59.2), "60 seconds");
  assert.equal(duration(60), "1 minute");
  assert.equal(duration(61), "2 minutes");
  assert.equal(duration(86_400), "24 hours");
});

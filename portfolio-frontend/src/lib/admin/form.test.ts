import assert from "node:assert/strict";
import { test } from "node:test";

import { nextPosition, readText, readTexts } from "./form.ts";

test("texts come without the line breaks of Windows and without space around them", () => {
  const data = new FormData();
  data.set("solution", "  One\r\n\r\n- two\r\n- three \r\n");
  data.set("title", " TrackPulse ");

  assert.equal(readText(data, "solution"), "One\n\n- two\n- three");
  assert.deepEqual(readTexts(data, ["title", "slug"]), { title: "TrackPulse", slug: "" });
});

test("something new comes after the last one, wherever that is", () => {
  assert.equal(nextPosition([]), 0);
  assert.equal(nextPosition([{ display_order: 1 }, { display_order: 6 }, { display_order: 2 }]), 7);
});

import assert from "node:assert/strict";
import { test } from "node:test";

import { readErrors } from "./errors.ts";

test("a refusal as a whole is about the form", () => {
  assert.deepEqual(readErrors({ detail: "Not found." }), { fields: {}, form: "Not found." });
  assert.deepEqual(readErrors({ non_field_errors: ["One.", "Two."] }), { fields: {}, form: "One. Two." });
});

test("every field gets its own text", () => {
  assert.deepEqual(readErrors({ email: ["Enter a valid email address."], name: ["Too long.", "No."] }), {
    fields: { email: "Enter a valid email address.", name: "Too long. No." },
    form: null,
  });
});

test("a field that is a list has its texts one level further down", () => {
  assert.deepEqual(readErrors({ technologies: { "1": ["This skill does not exist."] } }).fields, {
    technologies: "This skill does not exist.",
  });
});

test("an answer that is not JSON of that kind says nothing", () => {
  for (const body of [null, undefined, "<html>", ["x"], 5]) {
    assert.deepEqual(readErrors(body), { fields: {}, form: null });
  }
});

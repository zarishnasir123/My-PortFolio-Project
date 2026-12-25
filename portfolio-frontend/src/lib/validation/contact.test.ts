import assert from "node:assert/strict";
import { test } from "node:test";

import { CONTACT_LIMITS, validateContact } from "./contact.ts";

const GOOD = {
  name: "Sara Khan",
  email: "sara@example.com",
  subject: "A question",
  message: "Hello Zarish,\nhow did you draw the desk?",
};

test("a complete message is fine", () => {
  assert.deepEqual(validateContact(GOOD), {});
});

test("every field is needed, and spaces do not count", () => {
  const errors = validateContact({ name: " ", email: "", subject: "\t", message: "\n" });
  assert.deepEqual(Object.keys(errors).sort(), ["email", "message", "name", "subject"]);
});

test("the limits are the ones of the backend", () => {
  assert.deepEqual(validateContact({ ...GOOD, message: "x".repeat(CONTACT_LIMITS.message) }), {});
  assert.match(validateContact({ ...GOOD, message: "x".repeat(3001) }).message ?? "", /3000/);
  assert.match(validateContact({ ...GOOD, name: "x".repeat(101) }).name ?? "", /100/);
});

test("an email address has to look like one", () => {
  for (const email of ["sara", "sara@", "sara@example", "sara@example.", "a b@example.com", "@example.com"]) {
    assert.ok(validateContact({ ...GOOD, email }).email, email);
  }
  for (const email of ["sara@example.com", " sara@example.com ", "sara.khan+work@mail.example.com.pk"]) {
    assert.equal(validateContact({ ...GOOD, email }).email, undefined, email);
  }
});

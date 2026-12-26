import assert from "node:assert/strict";
import { test } from "node:test";

import { expiresAt, tokenName } from "./token.ts";

const token = (payload: unknown) =>
  `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;

test("a token says when it runs out", () => {
  assert.equal(expiresAt(token({ exp: 1_800_000_000, user_id: "1" })), 1_800_000_000_000);
});

test("what is no token has run out long ago", () => {
  for (const value of ["", "abc", "a.b.c", token({}), token({ exp: "soon" }), token(null)]) {
    assert.equal(expiresAt(value), 0);
  }
});

test("the name of a token is the end of its signature", () => {
  assert.equal(tokenName("header.payload.signature-0123456789ab"), "0123456789ab");
});

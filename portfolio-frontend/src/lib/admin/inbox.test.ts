import assert from "node:assert/strict";
import { test } from "node:test";

import { inboxAddress, readInboxQuery } from "./inbox.ts";

test("an address without anything shows the first page of all messages", () => {
  assert.deepEqual(readInboxQuery({}), { status: undefined, page: 1 });
  assert.equal(inboxAddress({ page: 1 }), "/admin/messages");
});

test("the address and what it shows belong together", () => {
  const address = inboxAddress({ status: "ARCHIVED", page: 3 });
  assert.equal(address, "/admin/messages?status=ARCHIVED&page=3");
  const query = Object.fromEntries(new URL(address, "https://example.com").searchParams);
  assert.deepEqual(readInboxQuery(query), { status: "ARCHIVED", page: 3 });
});

test("nonsense in the address shows the first page of all messages", () => {
  for (const query of [{ status: "DELETED", page: "-2" }, { status: ["NEW", "READ"], page: "1.5" }, { page: "x" }]) {
    assert.deepEqual(readInboxQuery(query), { status: undefined, page: 1 });
  }
});

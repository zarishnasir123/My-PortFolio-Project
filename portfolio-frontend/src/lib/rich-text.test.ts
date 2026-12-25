import assert from "node:assert/strict";
import { test } from "node:test";

import { parseBlocks, parseInline, splitTitle } from "./rich-text.ts";

const text = (value: string) => ({ kind: "text", value });

test("an empty line separates paragraphs, a single line break does not", () => {
  assert.deepEqual(parseBlocks("One\nstill one\r\n\r\nTwo"), [
    { kind: "paragraph", text: [text("One"), text(" "), text("still one")] },
    { kind: "paragraph", text: [text("Two")] },
  ]);
});

test("lines with a dash become one list, also right after a paragraph", () => {
  assert.deepEqual(parseBlocks("It does:\n- this\n- that"), [
    { kind: "paragraph", text: [text("It does:")] },
    { kind: "list", items: [[text("this")], [text("that")]] },
  ]);
});

test("bold and code are found inside a line", () => {
  assert.deepEqual(parseInline("**Locks:** uses `select_for_update()` here"), [
    { kind: "strong", value: "Locks:" },
    text(" uses "),
    { kind: "code", value: "select_for_update()" },
    text(" here"),
  ]);
});

test("a lonely mark stays as it is, and so does HTML", () => {
  assert.deepEqual(parseInline("2 ** 3 <b>x</b>"), [text("2 ** 3 <b>x</b>")]);
  assert.deepEqual(parseBlocks(""), []);
  assert.deepEqual(parseBlocks(" \n\n "), []);
});

test("the bold words at the start of a list item become its title", () => {
  assert.deepEqual(splitTitle(parseInline("**Double booking:** row locks and `F()` help")), {
    title: "Double booking",
    text: [text("Row locks and "), { kind: "code", value: "F()" }, text(" help")],
  });
  assert.deepEqual(splitTitle(parseInline("no **title** here")), {
    title: null,
    text: [text("no "), { kind: "strong", value: "title" }, text(" here")],
  });
  assert.deepEqual(splitTitle(parseInline("**Only this**")), { title: "Only this", text: [] });
});

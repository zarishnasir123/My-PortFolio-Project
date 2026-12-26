import assert from "node:assert/strict";
import { test } from "node:test";

import { firstPoint, parseBlocks, parseInline, splitTitle } from "./rich-text.ts";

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

test("the first point of a text is its first list item, or else its first paragraph", () => {
  assert.deepEqual(firstPoint("- **Stolen tokens:** only digests are stored.\n- **Slow:** fixed"), {
    title: "Stolen tokens",
    text: [text("Only digests are stored.")],
  });
  assert.deepEqual(firstPoint("Two people, one bug.\n\nAnd more."), {
    title: null,
    text: [text("Two people, one bug.")],
  });
  assert.equal(firstPoint(""), null);
});

test("a sentence before the list only leads to the first point", () => {
  assert.deepEqual(firstPoint("Two things were hard:\n- **Slow:** fixed\n- **Wrong:** fixed too"), {
    title: "Slow",
    text: [text("Fixed")],
  });
  // Here the list belongs to what comes later.
  assert.deepEqual(firstPoint("It took two weeks.\n\nWhat helped:\n\n- a new index"), {
    title: null,
    text: [text("It took two weeks.")],
  });
  assert.deepEqual(firstPoint("**Kafka** was new to me."), {
    title: null,
    text: [{ kind: "strong", value: "Kafka" }, text(" was new to me.")],
  });
});

test("a list item goes on in the next line, until there is an empty one", () => {
  assert.deepEqual(parseBlocks("- one\n  and more\n- two\n\nThe end."), [
    { kind: "list", items: [[text("one"), text(" "), text("and more")], [text("two")]] },
    { kind: "paragraph", text: [text("The end.")] },
  ]);
});

test("a title may be written with its sign outside of the stars, or with another one", () => {
  for (const source of ["**Slow**: fixed", "**Slow.** Fixed", "**Slow** – fixed", "**Slow:** fixed"]) {
    assert.deepEqual(splitTitle(parseInline(source)), { title: "Slow", text: [text("Fixed")] }, source);
  }
  assert.deepEqual(splitTitle(parseInline("**Latency:** -40 % after it")), {
    title: "Latency",
    text: [text("-40 % after it")],
  });
});

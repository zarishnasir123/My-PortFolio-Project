/**
 * The long texts in Django use a few marks: an empty line between paragraphs, "- " at
 * the start of a list item, **bold** and `code`. This file takes such a text apart, and
 * components/ui/RichText.tsx draws the parts. Nothing in it can become HTML.
 */
export type Block =
  | { kind: "paragraph"; text: Inline[] }
  | { kind: "list"; items: Inline[][] };

export interface Inline {
  kind: "text" | "strong" | "code";
  value: string;
}

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  // Whether the next line belongs to the block before it. An empty line ends a block.
  let open = false;

  for (const line of source.split(/\r?\n/)) {
    const text = line.trim();
    if (!text) {
      open = false;
      continue;
    }

    const last = open ? blocks.at(-1) : undefined;
    const item = /^[-*]\s+(.*)$/.exec(text)?.[1];
    if (item !== undefined) {
      if (last?.kind === "list") last.items.push(parseInline(item));
      else blocks.push({ kind: "list", items: [parseInline(item)] });
    } else if (last?.kind === "paragraph") {
      last.text.push({ kind: "text", value: " " }, ...parseInline(text));
    } else {
      blocks.push({ kind: "paragraph", text: parseInline(text) });
    }
    open = true;
  }
  return blocks;
}

export function parseInline(source: string): Inline[] {
  return source
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter(Boolean)
    .map((part) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return { kind: "strong", value: part.slice(2, -2) };
      if (/^`[^`]+`$/.test(part)) return { kind: "code", value: part.slice(1, -1) };
      return { kind: "text", value: part };
    });
}

/**
 * Takes "**Double booking:** row locks keep …" apart into "Double booking" and "Row
 * locks keep …", for a list that shows the first words as a heading. Without bold words
 * at the start there is no title.
 */
export function splitTitle(parts: Inline[]): { title: string | null; text: Inline[] } {
  const [first, second, ...rest] = parts;
  if (first?.kind !== "strong") return { title: null, text: parts };

  const title = first.value.replace(/:$/, "");
  if (second?.kind !== "text") return { title, text: parts.slice(1) };

  const start = second.value.trimStart();
  const value = start.charAt(0).toUpperCase() + start.slice(1);
  return { title, text: [{ kind: "text", value }, ...rest] };
}

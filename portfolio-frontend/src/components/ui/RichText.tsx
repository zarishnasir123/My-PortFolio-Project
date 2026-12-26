import { parseBlocks, splitTitle, type Inline } from "@/lib/rich-text";

import styles from "./RichText.module.css";

export interface RichTextProps {
  /** A text from Django, with the marks described in lib/rich-text.ts. */
  children: string;
  /**
   * What a list looks like. "rows" draws a line between its items. "cards" lets every item
   * stand on its own, with the bold words at its start as the heading.
   */
  lists?: "plain" | "rows" | "cards";
}

export default function RichText({ children, lists = "plain" }: RichTextProps) {
  return (
    <div className={`${styles.text} ${styles[lists]}`}>
      {parseBlocks(children).map((block, index) =>
        block.kind === "paragraph" ? (
          <p key={index}>
            <InlineText parts={block.text} />
          </p>
        ) : (
          <ul key={index}>
            {block.items.map((item, position) => (
              <li key={position}>{lists === "cards" ? <Card parts={item} /> : <InlineText parts={item} />}</li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

function Card({ parts }: { parts: Inline[] }) {
  const { title, text } = splitTitle(parts);
  return (
    <>
      {title && <h3>{title}</h3>}
      <p>
        <InlineText parts={text} />
      </p>
    </>
  );
}

/** A line of text with its bold words and its code. */
export function InlineText({ parts }: { parts: Inline[] }) {
  return parts.map(({ kind, value }, index) => {
    if (kind === "strong") return <strong key={index}>{value}</strong>;
    if (kind === "code") return <code key={index}>{value}</code>;
    return value;
  });
}

import { parseBlocks, splitTitle, type Inline } from "@/lib/rich-text";

import styles from "./RichText.module.css";

export interface RichTextProps {
  /** A text from Django, with the marks described in lib/rich-text.ts. */
  children: string;
  /** List items that start with bold words get those as a heading beside the text. */
  titled?: boolean;
}

export default function RichText({ children, titled = false }: RichTextProps) {
  return (
    <div className={titled ? `${styles.text} ${styles.titled}` : styles.text}>
      {parseBlocks(children).map((block, index) =>
        block.kind === "paragraph" ? (
          <p key={index}>
            <Line parts={block.text} />
          </p>
        ) : (
          <ul key={index}>
            {block.items.map((item, position) => (
              <li key={position}>
                <Item parts={item} titled={titled} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

function Item({ parts, titled }: { parts: Inline[]; titled: boolean }) {
  const { title, text } = titled ? splitTitle(parts) : { title: null, text: parts };

  return (
    <>
      {title && <strong>{title}</strong>}
      <span>
        <Line parts={text} />
      </span>
    </>
  );
}

function Line({ parts }: { parts: Inline[] }) {
  return parts.map(({ kind, value }, index) => {
    if (kind === "strong") return <strong key={index}>{value}</strong>;
    if (kind === "code") return <code key={index}>{value}</code>;
    return value;
  });
}

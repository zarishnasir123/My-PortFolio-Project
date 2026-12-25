import { previewReason } from "@/lib/api/preview";

import styles from "./PreviewNote.module.css";

/** Says that the page shows example content. Only whoever works on the site ever sees it. */
export default async function PreviewNote() {
  const reason = await previewReason();
  if (!reason) return null;

  return (
    <details className={styles.note}>
      <summary>Example content</summary>
      <p>
        {reason}. Until then this page shows the content of <code>src/content/preview.json</code>.
        Only you see this, in development.
      </p>
    </details>
  );
}

import type { ProjectImage } from "@/types/api";

import CaseSection from "./CaseSection";
import styles from "./CaseTexts.module.css";
import Gallery from "./Gallery";

/** The other pictures of a project, besides its cover. */
export default function Screens({ images }: { images: ProjectImage[] }) {
  return (
    <CaseSection id="screens" title="Screens" className={styles.single}>
      <Gallery images={images} />
    </CaseSection>
  );
}

import Image from "next/image";

import type { ProjectImage } from "@/types/api";

import styles from "./CaseCover.module.css";

/** The first picture of a project. It opens up to the full width while it scrolls into view. */
export default function CaseCover({ image }: { image: ProjectImage }) {
  return (
    <figure className={styles.cover}>
      <div className={styles.frame}>
        <Image src={image.url} alt={image.alt_text} fill sizes="100vw" preload />
      </div>
      {image.caption && <figcaption>{image.caption}</figcaption>}
    </figure>
  );
}

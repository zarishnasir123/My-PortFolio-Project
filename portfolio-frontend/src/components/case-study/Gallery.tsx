import Image from "next/image";

import Reveal from "@/components/ui/Reveal";
import type { ProjectImage } from "@/types/api";

import styles from "./Gallery.module.css";

/** The other pictures of a project. Each one opens in full size, which helps on a phone. */
export default function Gallery({ images }: { images: ProjectImage[] }) {
  return (
    <div className={styles.gallery}>
      {images.map(({ url, alt_text, caption }) => (
        <Reveal key={url} as="figure" kind="none" className={styles.picture}>
          <a href={url} target="_blank" rel="noreferrer" className={styles.frame}>
            <Image src={url} alt={alt_text} fill sizes="(min-width: 60rem) 70vw, 90vw" />
            <span className="visually-hidden">, opens in full size in a new tab</span>
          </a>
          {caption && <figcaption>{caption}</figcaption>}
        </Reveal>
      ))}
    </div>
  );
}

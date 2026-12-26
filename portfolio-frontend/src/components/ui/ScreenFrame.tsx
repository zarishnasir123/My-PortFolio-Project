import Image from "next/image";

import type { ProjectImage } from "@/types/api";

import styles from "./ScreenFrame.module.css";

export interface ScreenFrameProps {
  image: ProjectImage;
  /** What stands in the address bar. */
  address: string;
  sizes: string;
  /** For a picture that is there as soon as the page opens. */
  preload?: boolean;
  className?: string;
}

/**
 * A screenshot in the window of a browser. The API does not say how large a picture is, so
 * the window takes the shape of the picture. Only one that is much higher than wide loses its
 * lower end, because it would push the text beside it out of the window.
 */
export default function ScreenFrame({ image, address, sizes, preload, className }: ScreenFrameProps) {
  return (
    <figure className={className}>
      <div className={styles.window}>
        <p className={styles.bar} aria-hidden>
          <i />
          <i />
          <i />
          <span>{address}</span>
        </p>
        <Image src={image.url} alt={image.alt_text} width={1600} height={1000} sizes={sizes} preload={preload} />
      </div>
      {image.caption && <figcaption className={styles.caption}>{image.caption}</figcaption>}
    </figure>
  );
}

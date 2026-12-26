"use client";

import Image from "next/image";
import { useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

import { ArrowLeft, ArrowOut, ArrowRight, Close, Expand } from "@/components/ui/icons";
import { useCloseOnLeave } from "@/hooks/useCloseOnLeave";
import type { ProjectImage } from "@/types/api";

import styles from "./Gallery.module.css";

/**
 * The pictures of a project. Each one opens over the page, as large as the window allows.
 *
 * That is a <dialog>, so the browser itself keeps the focus inside, closes it with Escape
 * and gives the focus back to the picture afterwards.
 */
export default function Gallery({ images }: { images: ProjectImage[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // The picture that is open.
  const [current, setCurrent] = useState<number | null>(null);
  useCloseOnLeave(dialog);
  const image = current === null ? null : images[current];
  // With an odd number of pictures the first one gets a row of its own.
  const isWide = (index: number) => index === 0 && images.length % 2 === 1;

  const open = (index: number) => {
    setCurrent(index);
    dialog.current?.showModal();
  };
  const turn = (by: number) =>
    setCurrent((index) => (index === null ? null : (index + by + images.length) % images.length));
  const turnWithKeys = ({ key }: KeyboardEvent) => {
    if (key === "ArrowLeft") turn(-1);
    if (key === "ArrowRight") turn(1);
  };
  const closeBesidePicture = ({ target, currentTarget }: MouseEvent) => {
    if (target === currentTarget) dialog.current?.close();
  };

  return (
    <>
      <ul className={styles.gallery}>
        {images.map(({ url, alt_text, caption }, index) => (
          <li key={url} className={isWide(index) ? styles.wide : undefined}>
            <figure>
              <button type="button" className={styles.picture} aria-haspopup="dialog" onClick={() => open(index)}>
                <Image src={url} alt={alt_text} fill sizes={isWide(index) ? "100vw" : "(min-width: 48rem) 50vw, 100vw"} />
                <span className="visually-hidden">, open it larger</span>
                <Expand />
              </button>
              {caption && <figcaption>{caption}</figcaption>}
            </figure>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        className={styles.viewer}
        aria-label="Screenshot"
        onKeyDown={turnWithKeys}
        onClose={() => setCurrent(null)}
        onClick={closeBesidePicture}
      >
        {image && (
          <>
            {/* The API does not say how large a picture is. Its real shape replaces this one. */}
            <div key={image.url} className={styles.large} onClick={closeBesidePicture}>
              <Image
                src={image.url}
                alt={image.alt_text}
                width={1600}
                height={1000}
                sizes="(max-aspect-ratio: 1) 300vw, 100vw"
              />
            </div>
            <div className={styles.bar}>
              <p aria-live="polite">
                {image.caption}{" "}
                {images.length > 1 && (
                  <span>
                    {(current ?? 0) + 1} of {images.length}
                  </span>
                )}
              </p>
              {images.length > 1 && (
                <>
                  <button type="button" aria-label="Previous picture" onClick={() => turn(-1)}>
                    <ArrowLeft />
                  </button>
                  <button type="button" aria-label="Next picture" onClick={() => turn(1)}>
                    <ArrowRight />
                  </button>
                </>
              )}
              <a href={image.url} target="_blank" rel="noopener" aria-label="Open the picture in a new tab">
                <ArrowOut />
              </a>
              <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}>
                <Close />
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}

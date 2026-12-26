"use client";

import Link from "next/link";
import { useRef } from "react";

import { Close, Menu } from "@/components/ui/icons";
import SmartLink from "@/components/ui/SmartLink";
import { SECTIONS, sectionHref } from "@/content/navigation";

import styles from "./MobileMenu.module.css";

export interface MobileMenuProps {
  github: string;
  linkedin: string;
}

/**
 * The navigation on a narrow window. It comes down like the curtain of the loader.
 *
 * It is a <dialog>, so the browser itself keeps the focus inside, closes it with Escape
 * and gives the focus back to the button afterwards.
 */
export default function MobileMenu({ github, linkedin }: MobileMenuProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  return (
    <>
      <button
        type="button"
        className={styles.open}
        aria-haspopup="dialog"
        aria-label="Open the menu"
        onClick={() => dialog.current?.showModal()}
      >
        <Menu />
      </button>
      <dialog ref={dialog} className={styles.menu} aria-label="Menu">
        <button type="button" className={styles.close} aria-label="Close the menu" onClick={close}>
          <Close />
        </button>
        <nav aria-label="Main">
          <ul className={styles.sections}>
            {SECTIONS.map(({ id, label }) => (
              <li key={id}>
                <Link href={sectionHref(id)} onClick={close}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <ul className={styles.elsewhere}>
          {github && (
            <li>
              <SmartLink href={github}>GitHub</SmartLink>
            </li>
          )}
          {linkedin && (
            <li>
              <SmartLink href={linkedin}>LinkedIn</SmartLink>
            </li>
          )}
        </ul>
      </dialog>
    </>
  );
}

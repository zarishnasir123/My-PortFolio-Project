"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { PAGE_ORDER, SECTIONS, sectionHref } from "@/content/navigation";
import { useActiveSection } from "@/hooks/useActiveSection";

import styles from "./SiteNav.module.css";

/** The links in the bar, with a mark on the section that is being read. */
export default function SiteNav() {
  const pathname = usePathname();
  const isLandingPage = pathname === "/";
  const section = useActiveSection(PAGE_ORDER, isLandingPage);
  const active = isLandingPage ? (section ?? "home") : pathname.startsWith("/projects/") ? "projects" : null;

  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const element = list.current;
    if (!element) return;

    // The mark is one element that slides from link to link, so it has to know where they are.
    const move = () => {
      const link = element.querySelector<HTMLElement>("[aria-current]");
      element.toggleAttribute("data-marked", link !== null);
      if (!link) return;
      element.style.setProperty("--left", `${link.offsetLeft}px`);
      element.style.setProperty("--width", `${link.offsetWidth}px`);
    };
    const observer = new ResizeObserver(move);
    observer.observe(element);
    move();
    return () => observer.disconnect();
  }, [active]);

  return (
    <nav className={styles.nav} aria-label="Main">
      <ul ref={list} className={styles.links}>
        {SECTIONS.map(({ id, label }) => (
          <li key={id}>
            <Link href={sectionHref(id)} aria-current={id === active ? "location" : undefined}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

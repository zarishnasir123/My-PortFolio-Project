"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

import styles from "./AdminNav.module.css";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/messages", label: "Messages" },
  { href: "/admin/projects", label: "Projects" },
  { href: "/admin/skills", label: "Skills" },
  { href: "/admin/education", label: "Education" },
  { href: "/admin/profile", label: "Profile" },
] as const;

export interface AdminNavProps {
  /** The number of new messages, as soon as it is known. */
  messages: ReactNode;
}

export default function AdminNav({ messages }: AdminNavProps) {
  const pathname = usePathname();
  const row = useRef<HTMLUListElement>(null);

  // On a phone the row is longer than the window. The link of this page comes to its middle, and
  // again when the number of new messages is there and makes the row longer.
  useEffect(() => {
    const list = row.current;
    if (!list) return;
    const center = () => {
      const link = list.querySelector("[aria-current]")?.getBoundingClientRect();
      if (!link) return;
      const { left, width } = list.getBoundingClientRect();
      list.scrollLeft += link.left + link.width / 2 - (left + width / 2);
    };
    const observer = new ResizeObserver(center);
    for (const item of list.children) observer.observe(item);
    return () => observer.disconnect();
  }, [pathname]);

  return (
    <nav aria-label="Dashboard" className={styles.nav}>
      <ul ref={row}>
        {LINKS.map(({ href, label }) => {
          const isHere = pathname === href;
          // A project or a message belongs to its list.
          const isInside = href !== "/admin" && pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link href={href} aria-current={isHere ? "page" : isInside ? "true" : undefined}>
                {label}
                {href === "/admin/messages" && messages}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

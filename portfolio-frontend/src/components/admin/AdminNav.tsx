"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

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

  return (
    <nav aria-label="Dashboard" className={styles.nav}>
      <ul>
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

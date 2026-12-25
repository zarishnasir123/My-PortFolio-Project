import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { ArrowLeft } from "@/components/ui/icons";

import styles from "./AdminPage.module.css";

export interface AdminPageProps {
  title: string;
  /** One sentence on what this page is for. */
  text?: string;
  /** The way back to a list. */
  back?: { href: string; label: string };
  /** The main thing to do here, for example "New project". */
  action?: ReactNode;
  /** What needs Django. The heading does not wait for it. */
  children: ReactNode;
}

/** A page of the dashboard: the heading at once, and the content as soon as it is there. */
export default function AdminPage({ title, text, back, action, children }: AdminPageProps) {
  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div>
          {back && (
            <Link href={back.href} className={styles.back}>
              <ArrowLeft />
              {back.label}
            </Link>
          )}
          <h1>{title}</h1>
          {text && <p>{text}</p>}
        </div>
        {action}
      </header>
      <Suspense
        fallback={
          <p role="status" className={styles.loading}>
            Loading…
          </p>
        }
      >
        {children}
      </Suspense>
    </div>
  );
}

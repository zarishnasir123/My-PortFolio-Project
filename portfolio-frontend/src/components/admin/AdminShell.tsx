import { Suspense, type ReactNode } from "react";

import LogoMark from "@/components/ui/LogoMark";
import { adminRequest } from "@/lib/admin/api";
import type { AdminMessageRow } from "@/types/admin";
import type { Page } from "@/types/api";

import AdminNav from "./AdminNav";
import styles from "./AdminShell.module.css";

/** The frame of the dashboard: the navigation on the left, or at the top on a phone. */
export default function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <div className={styles.side}>
        <p className={styles.brand}>
          <span className={styles.badge}>
            <LogoMark />
          </span>
          Dashboard
        </p>
        <Suspense>
          <AdminNav
            messages={
              <Suspense>
                <NewMessages />
              </Suspense>
            }
          />
        </Suspense>
        <div className={styles.tools}>
          <a href="/" target="_blank">
            View site
          </a>
          {/* No action: the browser has to load a whole new page, see logout/route.ts. */}
          <form action="/admin/logout" method="post">
            <button type="submit">Log out</button>
          </form>
        </div>
      </div>
      <main id="content" className={styles.main}>
        {children}
      </main>
    </div>
  );
}

/** How many messages wait. Without an answer there is no number, and the page itself says why. */
async function NewMessages() {
  const page = await adminRequest<Page<AdminMessageRow>>("messages/?status=NEW&page_size=1").catch(() => null);
  if (!page?.count) return null;

  return (
    <span className={styles.count}>
      {page.count}
      <span className="visually-hidden"> new</span>
    </span>
  );
}

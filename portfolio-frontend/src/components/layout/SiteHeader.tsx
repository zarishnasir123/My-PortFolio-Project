import Link from "next/link";
import { Suspense } from "react";

import LogoMark from "@/components/ui/LogoMark";
import type { Profile } from "@/types/api";

import MobileMenu from "./MobileMenu";
import SiteNav from "./SiteNav";
import styles from "./SiteHeader.module.css";

export interface SiteHeaderProps {
  profile: Profile;
}

/** The navigation: a small bar that floats above the page. */
export default function SiteHeader({ profile }: SiteHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link href="/" className={styles.home} data-logo aria-label={`${profile.full_name}, home`}>
          <span className={styles.badge}>
            <LogoMark />
          </span>
          <span className={styles.name}>{profile.full_name}</span>
        </Link>
        <Suspense>
          <SiteNav />
        </Suspense>
        <MobileMenu github={profile.github_url} linkedin={profile.linkedin_url} />
      </div>
    </header>
  );
}

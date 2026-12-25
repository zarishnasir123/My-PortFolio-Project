import Reveal from "@/components/ui/Reveal";
import Signature from "@/components/ui/Signature";
import SmartLink from "@/components/ui/SmartLink";
import { SECTIONS, sectionHref } from "@/content/navigation";
import { apiBaseUrl } from "@/lib/api/client";
import type { Profile } from "@/types/api";

import styles from "./SiteFooter.module.css";

export interface SiteFooterProps {
  profile: Profile;
}

export default function SiteFooter({ profile }: SiteFooterProps) {
  const elsewhere = [
    { label: "GitHub", href: profile.github_url },
    { label: "LinkedIn", href: profile.linkedin_url },
    { label: profile.email, href: profile.email && `mailto:${profile.email}` },
  ].filter(({ href }) => href);

  return (
    <footer className={styles.footer}>
      <Reveal kind="none" className={styles.top}>
        <Signature className={styles.signature} />
        <nav className={styles.links} aria-label="Footer">
          <Links title="Sections" links={SECTIONS.map(({ id, label }) => ({ label, href: sectionHref(id) }))} />
          <Links title="Elsewhere" links={elsewhere} />
        </nav>
      </Reveal>
      <div className={styles.note}>
        <p>
          {profile.full_name}
          {profile.location && <>, {profile.location}</>}
        </p>
        <p>
          The content of this site comes from my own Django REST Framework API.{" "}
          <a href={`${apiBaseUrl()}/api/docs/`}>Read its documentation</a>
        </p>
      </div>
    </footer>
  );
}

function Links({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return (
    <div>
      <h2>{title}</h2>
      <ul>
        {links.map(({ label, href }) => (
          <li key={href}>
            <SmartLink href={href}>{label}</SmartLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

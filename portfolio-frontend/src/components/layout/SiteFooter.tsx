import { cacheLife } from "next/cache";

import { GitHub, LinkedIn, Mail } from "@/components/ui/icons";
import Reveal from "@/components/ui/Reveal";
import Signature from "@/components/ui/Signature";
import SmartLink from "@/components/ui/SmartLink";
import { SECTIONS, sectionHref } from "@/content/navigation";
import type { Profile } from "@/types/api";

import styles from "./SiteFooter.module.css";

export interface SiteFooterProps {
  profile: Profile;
}

export default async function SiteFooter({ profile }: SiteFooterProps) {
  const { full_name, email, github_url, linkedin_url } = profile;
  const mail = email && `mailto:${email}`;
  const elsewhere = [
    { label: "GitHub", href: github_url },
    { label: "LinkedIn", href: linkedin_url },
    { label: email, href: mail },
  ].filter(({ href }) => href);
  const icons = [
    { name: "Email", href: mail, icon: <Mail /> },
    { name: "LinkedIn", href: linkedin_url, icon: <LinkedIn /> },
    { name: "GitHub", href: github_url, icon: <GitHub /> },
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
          © {await currentYear()} {full_name}
        </p>
        <ul className={styles.icons}>
          {icons.map(({ name, href, icon }) => (
            <li key={name}>
              <SmartLink href={href}>
                {icon}
                <span className="visually-hidden">{name}</span>
              </SmartLink>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}

/** The year of the copyright. It is read again once a day, so that it changes at New Year by itself. */
async function currentYear(): Promise<number> {
  "use cache";
  cacheLife({ revalidate: 24 * 60 * 60 });
  return new Date().getFullYear();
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

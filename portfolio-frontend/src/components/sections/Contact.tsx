import type { ReactNode } from "react";

import ContactForm from "@/components/contact/ContactForm";
import { Beat, BeatStep, Scene } from "@/components/story/Beat";
import { ArrowOut } from "@/components/ui/icons";
import SectionHeading from "@/components/ui/SectionHeading";
import SmartLink from "@/components/ui/SmartLink";
import { apiBaseUrl } from "@/lib/api/client";
import { shortUrl } from "@/lib/format";
import type { Profile } from "@/types/api";

import styles from "./Contact.module.css";

/**
 * The last scene. While a visitor writes, the laptop on her desk shows the request that it is
 * going to be, and then what the API has answered.
 */
export default function Contact({ profile }: { profile: Profile }) {
  const ways = [
    { name: "Email", href: profile.email && `mailto:${profile.email}`, text: profile.email },
    { name: "LinkedIn", href: profile.linkedin_url, text: shortUrl(profile.linkedin_url) },
    { name: "GitHub", href: profile.github_url, text: shortUrl(profile.github_url) },
  ].filter(({ href }) => href);

  return (
    <Beat id="contact" labelledBy="contact-title" steps={1} pace={0.5} className={styles.contact}>
      <Scene className={styles.scene}>
        <BeatStep side="left" className={styles.columns}>
          <div className={styles.invitation}>
            <SectionHeading
              id="contact-title"
              label="Get in touch"
              endpoint="POST /api/v1/contact/"
              quiet="Let’s build"
              strong="something meaningful."
            >
              An idea, a question or just a hello: write to me, and it lands right here on my desk.
            </SectionHeading>
            <ul className={styles.ways}>
              {ways.map(({ name, href, text }) => (
                <li key={name}>
                  <SmartLink href={href}>
                    <span className={styles.name}>{name}</span> <span className={styles.address}>{breakable(text)}</span>
                    <ArrowOut />
                  </SmartLink>
                </li>
              ))}
            </ul>
          </div>
          <ContactForm apiUrl={apiBaseUrl()} />
        </BeatStep>
      </Scene>
    </Beat>
  );
}

/** On a phone a long email address breaks after its @, and not before its last letter. */
function breakable(address: string): ReactNode {
  const [name, host] = address.split("@");
  if (!host) return address;
  return (
    <>
      {name}@<wbr />
      {host}
    </>
  );
}

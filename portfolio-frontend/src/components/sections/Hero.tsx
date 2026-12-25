import Image from "next/image";

import { ButtonLink, TextLink } from "@/components/ui/Button";
import { Beat, BeatStep, Scene } from "@/components/story/Beat";
import { sectionHref } from "@/content/navigation";
import type { Profile } from "@/types/api";

import styles from "./Hero.module.css";

export interface HeroProps {
  profile: Profile;
  /** Whether there is work to explore yet. */
  hasProjects: boolean;
}

/**
 * The first screen: she sits at her desk between the two words of her name. The desk is
 * drawn by the story. Everything else is plain HTML made on the server, so search engines
 * read all of it.
 */
export default function Hero({ profile, hasProjects }: HeroProps) {
  const words = profile.full_name.trim().split(/\s+/);
  const first = words.slice(0, Math.max(1, words.length - 1)).join(" ");
  const last = words.slice(Math.max(1, words.length - 1)).join(" ");

  return (
    <Beat id="home" labelledBy="greeting" steps={1} pace={0.4} className={styles.hero}>
      {/* Behind the desk, so it cannot be a part of the scene, which is in front of it. */}
      <div className={styles.behind}>
        <h1 id="greeting" className={styles.words} data-behind>
          <span className={styles.hello}>Hello, I’m</span> <span className={styles.first}>{first}</span>{" "}
          <span className={styles.last}>{last}</span>
        </h1>
      </div>

      {/* The first picture of the 3D scene, until that is there, and for everybody who goes
          without it. Its 2400 pixels show 4 units of the scene. It shows her, so it is in the
          folder that stays out of Git. */}
      <div className={styles.still} data-behind>
        <Image
          src="/avatar/home-v3.webp"
          width={2400}
          height={924}
          sizes="(max-width: 60rem) 160vw, 120vw"
          preload
          fetchPriority="high"
          alt={`An illustration of ${profile.full_name} with headphones, sitting at a desk behind a laptop`}
        />
      </div>

      <Scene className={styles.scene}>
        <BeatStep side="both" className={styles.text}>
          <p className={styles.badge}>{profile.professional_title}</p>
          <div className={styles.intro}>
            <p className={styles.tagline}>
              I build what happens <strong>after you press the button.</strong>
            </p>
            <div className={styles.actions}>
              {hasProjects ? (
                <>
                  <ButtonLink href={sectionHref("projects")}>Explore my work</ButtonLink>
                  <TextLink href={sectionHref("contact")}>Get in touch</TextLink>
                </>
              ) : (
                // Until the first project is published, there is nothing to explore yet.
                <>
                  <ButtonLink href={sectionHref("contact")}>Get in touch</ButtonLink>
                  {profile.github_url && <TextLink href={profile.github_url}>See my code</TextLink>}
                </>
              )}
            </div>
          </div>
        </BeatStep>
      </Scene>
    </Beat>
  );
}

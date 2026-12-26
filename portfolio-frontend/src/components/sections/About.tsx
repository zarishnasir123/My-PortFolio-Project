import Image from "next/image";
import type { ReactNode } from "react";

import { Beat, BeatStep, Scene } from "@/components/story/Beat";
import HoodieCat from "@/components/story/HoodieCat";
import ScrollText from "@/components/ui/ScrollText";
import SectionHeading from "@/components/ui/SectionHeading";
import SmartLink from "@/components/ui/SmartLink";
import { nameList, yearRange } from "@/lib/format";
import type { Education, Profile, SkillGroup } from "@/types/api";

import styles from "./About.module.css";

export interface AboutProps {
  profile: Profile;
  education: Education[];
  skillGroups: SkillGroup[];
}

export default function About({ profile, education, skillGroups }: AboutProps) {
  const { introduction } = profile;

  return (
    <Beat
      id="about"
      labelledBy="about-title"
      steps={introduction ? 2 : 1}
      pace={0.8}
      className={styles.about}
    >
      <Scene className={styles.scene}>
        <BeatStep side="left" className={styles.start}>
          <SectionHeading
            id="about-title"
            label="About"
            endpoint="GET /api/v1/profile/"
            quiet="Curious by nature."
            strong="Engineer by choice."
          >
            When I use an app, I wonder what happens behind the screen. That is the part I build.
          </SectionHeading>
          <Facts profile={profile} education={education} skillGroups={skillGroups} />
        </BeatStep>
        {introduction && (
          <BeatStep side="left">
            <ScrollText className={styles.introduction}>{introduction}</ScrollText>
          </BeatStep>
        )}
        <HoodieCat />
      </Scene>
    </Beat>
  );
}

function Facts({ profile, education, skillGroups }: AboutProps) {
  const [degree] = education;
  // The first language, the first tool of the backend and the first database.
  const tools = skillGroups.slice(0, 3).flatMap(({ skills }) => skills.slice(0, 1));

  return (
    <div className={styles.side}>
      {profile.photo_url && (
        <figure className={styles.photo}>
          <Image src={profile.photo_url} alt={profile.full_name} fill sizes="(min-width: 60rem) 20rem, 90vw" />
        </figure>
      )}
      <dl className={styles.facts}>
        {tools.length > 0 && <Fact name="Works with">{nameList(tools, 3)}</Fact>}
        {degree && (
          <Fact name="Degree">
            {degree.degree} {degree.field_of_study}, {yearRange(degree.start_year, degree.end_year)}
          </Fact>
        )}
        {profile.location && <Fact name="Location">{profile.location}</Fact>}
        {(profile.github_url || profile.linkedin_url) && (
          <Fact name="Elsewhere">
            {profile.github_url && <SmartLink href={profile.github_url}>GitHub</SmartLink>}
            {profile.linkedin_url && <SmartLink href={profile.linkedin_url}>LinkedIn</SmartLink>}
          </Fact>
        )}
      </dl>
    </div>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

import type { Metadata } from "next";
import { ViewTransition } from "react";

import About from "@/components/sections/About";
import Approach from "@/components/sections/Approach";
import Contact from "@/components/sections/Contact";
import Hero from "@/components/sections/Hero";
import Journey from "@/components/sections/Journey";
import Projects from "@/components/sections/Projects";
import Skills from "@/components/sections/Skills";
import StructuredData from "@/components/seo/StructuredData";
import type { ScreenContent } from "@/components/story/LaptopScreen";
import Story from "@/components/story/Story";
import { getEducation } from "@/lib/api/education";
import { getProfile } from "@/lib/api/profile";
import { getFeaturedProjects, getProject, getProjects } from "@/lib/api/projects";
import { getSkillGroups } from "@/lib/api/skills";
import { person } from "@/lib/person";
import { firstPoint } from "@/lib/rich-text";

/** So many projects get a stop of their own in the story. The others follow in a list. */
const MOST_STOPS = 5;

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getProfile();
  const title = profile.full_name;
  const description = profile.short_bio;

  return {
    title,
    description,
    alternates: { canonical: "/" },
    openGraph: { type: "profile", url: "/", siteName: profile.full_name, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function HomePage() {
  const [profile, featured, projects, skillGroups, education] = await Promise.all([
    getProfile(),
    getFeaturedProjects(),
    getProjects(),
    getSkillGroups(),
    getEducation(),
  ]);

  // The featured ones first, then the others in the order of the API.
  const ordered = [
    ...featured,
    ...projects.filter(({ slug }) => !featured.some((project) => project.slug === slug)),
  ];
  const stops = await Promise.all(
    ordered.slice(0, MOST_STOPS).map(async (card) => {
      const project = await getProject(card.slug);
      return { ...card, challenge: firstPoint(project?.technical_challenges ?? "") };
    }),
  );
  const { full_name, professional_title, location } = profile;
  const screen: ScreenContent = {
    person: { full_name, professional_title, location },
    projects: stops.map(({ slug, title, cover_image }) => ({
      slug,
      title,
      picture: cover_image?.url ?? null,
    })),
    groups: skillGroups.map(({ name, skills }) => ({ name, skills: skills.map((skill) => skill.name) })),
    education: education.map(({ institution, degree, field_of_study }) => ({
      institution,
      degree,
      field_of_study,
    })),
  };

  return (
    <ViewTransition enter="page" exit="page" default="none">
      <Story screen={screen}>
        <StructuredData data={{ "@type": "ProfilePage", mainEntity: person(profile) }} />
        <Hero profile={profile} hasProjects={stops.length > 0} />
        <About profile={profile} education={education} skillGroups={skillGroups} />
        <Projects featured={stops} others={ordered.slice(MOST_STOPS)} githubUrl={profile.github_url} />
        <Skills groups={skillGroups} />
        <Journey education={education} />
        <Approach />
        <Contact profile={profile} />
      </Story>
    </ViewTransition>
  );
}

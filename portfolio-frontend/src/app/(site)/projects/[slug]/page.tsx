import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";

import CaseHeader from "@/components/case-study/CaseHeader";
import { Challenges, Details, Overview, Problem } from "@/components/case-study/CaseTexts";
import Journey from "@/components/case-study/Journey";
import NextProject from "@/components/case-study/NextProject";
import Screens from "@/components/case-study/Screens";
import StructuredData from "@/components/seo/StructuredData";
import { SYSTEMS } from "@/content/systems";
import { getProfile } from "@/lib/api/profile";
import { getProject, getProjects } from "@/lib/api/projects";
import { person } from "@/lib/person";
import { SITE_URL } from "@/lib/site";
import type { Profile, ProjectDetail } from "@/types/api";

type Props = PageProps<"/projects/[slug]">;

/** Next.js wants at least one project at build time, also when none is published yet. */
const NO_PROJECT = "__none__";

/**
 * All of the page is a static file. A project that is published after the build gets its
 * page with the first visit, and an unknown one is answered with a real 404.
 */
export const ensureStatic = "navigation";

/**
 * Nothing on this page is the same for all projects, so there is no empty frame of it to show
 * first. The links that lead here load the whole page ahead instead.
 */
export const instant = false;

export async function generateStaticParams() {
  const projects = await getProjects();
  return projects.length > 0 ? projects.map(({ slug }) => ({ slug })) : [{ slug: NO_PROJECT }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [project, profile] = await Promise.all([getProject(slug), getProfile()]);
  if (!project) return { title: "Page not found" };

  const title = `${project.title}: a case study by ${profile.full_name}`;
  const description = project.short_description;
  const url = `/projects/${slug}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", url, siteName: profile.full_name, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const [project, projects, profile] = await Promise.all([
    getProject(slug),
    getProjects(),
    getProfile(),
  ]);
  if (!project) notFound();

  const position = projects.findIndex((other) => other.slug === slug);
  const next = projects[(position + 1) % projects.length];
  const system = SYSTEMS[slug];
  // The cover is at the top already.
  const pictures = project.images.filter(({ url }) => url !== project.cover_image?.url);

  return (
    <ViewTransition enter="page" exit="page" default="none">
      <article>
        <StructuredData data={structuredData(project, profile)} />
        <CaseHeader project={project} />
        <Overview project={project} />
        <Problem project={project} />
        {system && <Journey system={system} />}
        <Details project={project} />
        <Challenges project={project} />
        {pictures.length > 0 && <Screens images={pictures} />}
        {next && next.slug !== slug && <NextProject project={next} />}
      </article>
    </ViewTransition>
  );
}

function structuredData(project: ProjectDetail, profile: Profile) {
  const url = new URL(`/projects/${project.slug}`, SITE_URL).href;

  return {
    "@graph": [
      {
        "@type": "SoftwareSourceCode",
        name: project.title,
        description: project.short_description,
        url,
        codeRepository: project.github_url || undefined,
        image: project.cover_image?.url,
        keywords: project.technologies.map(({ name }) => name).join(", "),
        datePublished: project.published_at ?? undefined,
        author: person(profile),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: profile.full_name, item: SITE_URL.href },
          { "@type": "ListItem", position: 2, name: project.title, item: url },
        ],
      },
    ],
  };
}

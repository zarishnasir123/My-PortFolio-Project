import "server-only";

import type { Page, ProjectCard, ProjectDetail } from "@/types/api";

import { isNotFound, readCached, rememberMissing } from "./cache";
import { preview } from "./preview";

/** The API sends at most this many projects at once. A portfolio has fewer. */
const MOST_PROJECTS = 50;

/** Every published project, in the order that the dashboard gives them. */
export async function getProjects(): Promise<ProjectCard[]> {
  "use cache";
  const page = await readCached<Pick<Page<ProjectCard>, "results">>(
    `projects/?page_size=${MOST_PROJECTS}`,
    { results: [] },
  );
  // Only during development there is example content, see preview.ts.
  return page.results.length > 0 ? page.results : ((await preview())?.projects ?? []);
}

/** The published projects that are marked as featured. */
export async function getFeaturedProjects(): Promise<ProjectCard[]> {
  "use cache";
  return readCached<ProjectCard[]>("projects/featured/", []);
}

/** One project with all its texts, or null when there is no published one by that name. */
export async function getProject(slug: string): Promise<ProjectDetail | null> {
  "use cache";
  // Django would answer with a 404 as well, but nothing except a slug belongs in its address.
  if (!/^[\w-]+$/.test(slug)) return null;

  try {
    return await readCached<ProjectDetail | null>(`projects/${slug}/`, await findPreview(slug));
  } catch (error) {
    if (!isNotFound(error)) throw error;
    rememberMissing();
    // As long as nothing is published, the example projects are shown, so they have pages too.
    return (await getProjects()).some((project) => project.slug === slug) ? findPreview(slug) : null;
  }
}

async function findPreview(slug: string): Promise<ProjectDetail | null> {
  return (await preview())?.projects.find((project) => project.slug === slug) ?? null;
}

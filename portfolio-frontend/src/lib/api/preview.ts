import "server-only";

import { cacheLife } from "next/cache";

import type { Education, Profile, ProjectDetail, SkillGroup } from "@/types/api";

import { reason, request } from "./client";

/** Example content in the form in which the API sends it. */
interface Preview {
  profile: Profile;
  projects: ProjectDetail[];
  skillGroups: SkillGroup[];
  education: Education[];
}

/**
 * Example content for "next dev", so that the pages can be worked on while Django does not
 * run or has nothing published yet. On the real site it does not exist: there, only what
 * is published in Django is ever shown.
 */
export async function preview(): Promise<Preview | null> {
  if (process.env.NODE_ENV !== "development") return null;
  const [{ default: content }, { PREVIEW_IMAGES }] = await Promise.all([
    import("@/content/preview.json"),
    import("@/content/preview-images"),
  ]);
  const projects = content.projects.map((project) => {
    const images = PREVIEW_IMAGES[project.slug] ?? [];
    return { ...project, images, cover_image: images[0] ?? null };
  });
  return { ...content, projects };
}

/** Why the pages show the example content right now, or null when they do not. */
export async function previewReason(): Promise<string | null> {
  "use cache";
  // The example content itself stands in for a minute as well, see readCached().
  cacheLife({ revalidate: 60 });
  if (process.env.NODE_ENV !== "development") return null;
  try {
    const { count } = await request<{ count: number }>("projects/?page_size=1");
    return count > 0 ? null : "Django has no published project yet";
  } catch (error) {
    return `Django does not answer: ${reason(error)}`;
  }
}

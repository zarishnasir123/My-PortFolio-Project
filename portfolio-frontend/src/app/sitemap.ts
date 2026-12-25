import type { MetadataRoute } from "next";

import { getProjects } from "@/lib/api/projects";
import { SITE_URL } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const projects = await getProjects();

  return [
    { url: SITE_URL.href },
    ...projects.map(({ slug, published_at }) => ({
      url: new URL(`/projects/${slug}`, SITE_URL).href,
      lastModified: published_at ?? undefined,
    })),
  ];
}

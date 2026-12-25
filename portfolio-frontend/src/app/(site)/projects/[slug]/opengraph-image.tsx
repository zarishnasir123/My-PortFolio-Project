import { notFound } from "next/navigation";

import { SYSTEMS } from "@/content/systems";
import { getProfile } from "@/lib/api/profile";
import { getProject } from "@/lib/api/projects";
import { nameList } from "@/lib/format";
import { SHARE_IMAGE_SIZE, shareImage } from "@/lib/share-image";

export { generateStaticParams } from "./page";

export const alt = "The name of the project and what it does";
export const size = SHARE_IMAGE_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [project, profile] = await Promise.all([getProject(slug), getProfile()]);
  if (!project) notFound();

  return shareImage({
    label: `${profile.full_name}, case study`,
    title: project.title,
    text: project.short_description,
    note: nameList(project.technologies, 6),
    system: SYSTEMS[slug],
  });
}

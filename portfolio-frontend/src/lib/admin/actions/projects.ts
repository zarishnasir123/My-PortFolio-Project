"use server";

import { redirect } from "next/navigation";

import type { AdminProject } from "@/types/admin";

import { adminRequest, segment } from "../api";
import { change } from "../change";
import { failed, readText, readTexts, type FormState } from "../form";

const TEXTS = [
  "title",
  "slug",
  "short_description",
  "full_description",
  "problem_statement",
  "solution",
  "personal_contributions",
  "architecture",
  "key_features",
  "technical_challenges",
  "github_url",
  "live_url",
  "api_docs_url",
] as const;

/** What a form with a project sends to Django. */
function readProject(data: FormData) {
  return {
    ...readTexts(data, TEXTS),
    display_order: readText(data, "display_order") || "0",
    technologies: data.getAll("technologies").map(Number),
  };
}

export async function createProject(_: FormState, data: FormData): Promise<FormState> {
  let slug = "";
  const result = await change("Created.", async () => {
    const project = await adminRequest<AdminProject>("projects/", {
      method: "POST",
      body: readProject(data),
    });
    slug = project.slug;
  });
  if (result.status === "saved") redirect(`/admin/projects/${slug}`);
  return result;
}

const SWITCHED = {
  publish: "Published. Everybody can see it now.",
  unpublish: "Back to a draft. Visitors cannot see it any more.",
};

/**
 * Saves the texts first. The button that was pressed says what else should happen, so
 * publishing always means what the form shows, and not what was saved yesterday.
 */
export async function saveProject(slug: string, _: FormState, data: FormData): Promise<FormState> {
  const button = data.get("intent");
  const intent = button === "publish" || button === "unpublish" ? button : null;
  let project = null as AdminProject | null;

  const result = await change(intent ? SWITCHED[intent] : "Saved.", async () => {
    project = await adminRequest<AdminProject>(`projects/${segment(slug)}/`, {
      method: "PATCH",
      body: {
        ...readProject(data),
        // Only the form of a published project has this field, see ProjectForm.
        ...(data.has("can_feature") && { is_featured: data.has("is_featured") }),
      },
    });
    if (intent) await adminRequest(`projects/${segment(project.slug)}/${intent}/`, { method: "POST" });
  });

  // The address of the page has the slug in it.
  if (project && project.slug !== slug) redirect(`/admin/projects/${project.slug}`);
  if (project && intent === "publish" && result.status === "failed") {
    return failed("Saved as a draft, but not published yet. Some fields need another look.", result.fields);
  }
  return result;
}

export async function deleteProject(slug: string): Promise<FormState> {
  const result = await change("Deleted.", () =>
    adminRequest(`projects/${segment(slug)}/`, { method: "DELETE" }),
  );
  if (result.status === "saved") redirect("/admin/projects");
  return result;
}

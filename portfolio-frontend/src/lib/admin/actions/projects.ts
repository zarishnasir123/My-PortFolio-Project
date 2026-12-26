"use server";

import { redirect } from "next/navigation";

import type { AdminProject } from "@/types/admin";

import { adminRequest, segment } from "../api";
import { change, failure, refreshPublicSite, refreshPublicSiteLater } from "../change";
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

/** What the form says afterwards, by the button that was pressed. */
const DONE = {
  save: "Saved.",
  publish: "Published. Everybody can see it now.",
  unpublish:
    "Back to a draft. Visitors cannot open it any more, only copies of its pictures may stay online for a few hours.",
};

/**
 * The button that was pressed says what else should happen. The texts are saved every time, so
 * publishing always means what the form shows, and not what was saved yesterday.
 */
export async function saveProject(slug: string, _: FormState, data: FormData): Promise<FormState> {
  const button = data.get("intent");
  const intent = button === "publish" || button === "unpublish" ? button : "save";

  // A draft may have gaps, and a published project may not. So it becomes a draft first.
  if (intent === "unpublish") {
    try {
      await adminRequest(`projects/${segment(slug)}/unpublish/`, { method: "POST" });
    } catch (error) {
      return failure(error);
    }
  }

  let project = null as AdminProject | null;
  const result = await change(DONE[intent], async () => {
    project = await adminRequest<AdminProject>(`projects/${segment(slug)}/`, {
      method: "PATCH",
      body: {
        ...readProject(data),
        // Only the form of a published project has this field, see ProjectForm. A draft is
        // never featured.
        ...(intent !== "unpublish" && data.has("can_feature") && { is_featured: data.has("is_featured") }),
      },
    });
    if (intent === "publish") {
      await adminRequest(`projects/${segment(project.slug)}/publish/`, { method: "POST" });
    }
  });

  const isFailed = result.status === "failed";
  // The address of the page has the slug in it. The new page says what is still to do.
  if (project && project.slug !== slug) {
    const version = encodeURIComponent(project.updated_at);
    redirect(`/admin/projects/${project.slug}${isFailed ? `?failed=${version}` : ""}`);
  }
  // Two steps, and only the second one went wrong.
  if (isFailed && intent === "unpublish") {
    // The site has to forget the project all the same. Django names fields only when it is there.
    if (Object.keys(result.fields).length > 0) refreshPublicSite();
    else refreshPublicSiteLater();
    return failed(`It is a draft now, but the texts are not saved. ${result.message}`, result.fields);
  }
  if (isFailed && project) {
    return failed(`Saved as a draft, but not published yet. ${result.message}`, result.fields);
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

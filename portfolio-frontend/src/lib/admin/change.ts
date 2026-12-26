import "server-only";

import { revalidateTag, updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { after } from "next/server";

import { PUBLIC_CONTENT } from "@/lib/api/cache";
import { ApiError, reason } from "@/lib/api/client";
import { readErrors } from "@/lib/api/errors";
import { getProjects } from "@/lib/api/projects";
import { SITE_URL } from "@/lib/site";

import { SessionEnded } from "./api";
import { failed, saved, type FormState } from "./form";

/**
 * Runs a change in Django and says how it went. After a good one the public site is made
 * anew. What Django did not accept becomes texts for the form.
 */
export async function change(message: string, run: () => Promise<unknown>): Promise<FormState> {
  try {
    await run();
  } catch (error) {
    return failure(error);
  }
  refreshPublicSite();
  return saved(message);
}

/** What went wrong, in words for the form. */
export function failure(error: unknown): FormState {
  // redirect() and notFound() work with errors of their own, which have to get through.
  unstable_rethrow(error);

  if (error instanceof SessionEnded) {
    return failed("Your session has ended. Log in again in another tab, then come back and try again. This page keeps what you typed.");
  }
  if (error instanceof ApiError && error.status < 500) {
    const { fields, form } = readErrors(error.body);
    return failed(form ?? "Some fields need another look.", fields);
  }
  console.error(`A change in the dashboard failed. ${reason(error)}`);
  return failed(
    error instanceof ApiError
      ? "Django ran into an error, so this was not saved."
      : "Django did not answer. It may be waking up, so please try again in a moment.",
  );
}

/**
 * Throws the public pages away and makes them again at once, while Django is awake. The
 * next visitor then does not have to wait for it.
 */
export function refreshPublicSite(): void {
  updateTag(PUBLIC_CONTENT);

  after(async () => {
    const projects = await getProjects().catch(() => []);
    const paths = ["/", ...projects.map(({ slug }) => `/projects/${slug}`)];
    await Promise.allSettled(
      paths.map((path) => fetch(new URL(path, SITE_URL), { cache: "no-store", signal: AbortSignal.timeout(20_000) })),
    );
  });
}

/**
 * The same without a hurry: the next visitor still gets the old pages, and the new ones are
 * made meanwhile. For the moment when Django is away. refreshPublicSite() also makes the page
 * of the dashboard anew, and an error page would take the place of the form and its texts.
 */
export function refreshPublicSiteLater(): void {
  revalidateTag(PUBLIC_CONTENT, "max");
}

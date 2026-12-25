import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { ApiError, reason, request } from "./client";

/**
 * The name of everything that comes from the public API. When the dashboard changes
 * something, it asks for all of it anew: a renamed skill also shows up in the projects
 * that use it.
 */
export const PUBLIC_CONTENT = "portfolio";

const HOUR = 60 * 60;
const MINUTE = 60;

/**
 * Reads something from the public API and remembers it. Call it inside a function
 * with "use cache".
 *
 * The pages are static files. Once one is an hour old, the next visit still gets it at
 * once, and a new one is made in the background. A change in Django therefore shows up
 * within the hour, and a change in the dashboard at once.
 */
export async function readCached<T>(path: string, fallback: T): Promise<T> {
  cacheTag(PUBLIC_CONTENT);

  try {
    const content = await request<T>(path);
    // Without "expire" the page never gets too old to be shown.
    cacheLife({ revalidate: HOUR });
    return content;
  } catch (error) {
    // On the running site the error has to get out: then Next.js throws the new page
    // away and goes on serving the last good one. A 404 is no failure but an answer.
    if (!isBuildOrDevelopment() || isNotFound(error)) throw error;

    // There is no last good page yet. The fallback stands in, and the page is made
    // again a minute later.
    console.warn(`${path}: the API did not answer, so the fallback is used. ${reason(error)}`);
    cacheLife({ revalidate: MINUTE });
    return fallback;
  }
}

/** Remembers "this does not exist" for a short time only, because it may be published in a moment. */
export function rememberMissing(): void {
  cacheTag(PUBLIC_CONTENT);
  cacheLife({ revalidate: MINUTE });
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function isBuildOrDevelopment(): boolean {
  return (
    process.env.NODE_ENV === "development" || process.env.NEXT_PHASE === "phase-production-build"
  );
}

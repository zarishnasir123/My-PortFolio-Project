import "server-only";

import { FALLBACK } from "@/content/fallback";
import type { Profile } from "@/types/api";

import { isNotFound, readCached, rememberMissing } from "./cache";
import { preview } from "./preview";

export async function getProfile(): Promise<Profile> {
  "use cache";
  const example = (await preview())?.profile;

  try {
    return await readCached("profile/", example ?? FALLBACK.profile);
  } catch (error) {
    // A new database has no profile yet, and every page needs one. During development the
    // example stands in. On the real site the error has to get out, see readCached().
    if (!example || !isNotFound(error)) throw error;
    rememberMissing();
    return example;
  }
}

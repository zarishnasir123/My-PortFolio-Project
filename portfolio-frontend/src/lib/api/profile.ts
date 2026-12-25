import "server-only";

import { FALLBACK } from "@/content/fallback";
import type { Profile } from "@/types/api";

import { readCached } from "./cache";
import { preview } from "./preview";

export async function getProfile(): Promise<Profile> {
  "use cache";
  return readCached("profile/", (await preview())?.profile ?? FALLBACK.profile);
}

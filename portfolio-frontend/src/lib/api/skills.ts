import "server-only";

import { FALLBACK } from "@/content/fallback";
import type { SkillGroup } from "@/types/api";

import { readCached } from "./cache";
import { preview } from "./preview";

/** The skills in their groups. A group without skills has nothing to show. */
export async function getSkillGroups(): Promise<SkillGroup[]> {
  "use cache";
  const groups = await readCached("skills/", (await preview())?.skillGroups ?? FALLBACK.skillGroups);
  return groups.filter((group) => group.skills.length > 0);
}

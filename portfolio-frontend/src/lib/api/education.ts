import "server-only";

import type { Education } from "@/types/api";

import { readCached } from "./cache";
import { preview } from "./preview";

export async function getEducation(): Promise<Education[]> {
  "use cache";
  return readCached<Education[]>("education/", (await preview())?.education ?? []);
}

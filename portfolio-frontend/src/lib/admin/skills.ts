import "server-only";

import type { AdminSkill, AdminSkillCategory } from "@/types/admin";

import { load } from "./api";

export interface AdminSkillGroup extends AdminSkillCategory {
  skills: AdminSkill[];
}

/** The API sends the groups and the skills as two lists. This puts each skill into its group. */
export async function loadSkillGroups(): Promise<AdminSkillGroup[]> {
  const [categories, skills] = await Promise.all([
    load<AdminSkillCategory[]>("skill-categories/"),
    load<AdminSkill[]>("skills/"),
  ]);

  return categories.map((category) => ({
    ...category,
    skills: skills.filter((skill) => skill.category === category.id),
  }));
}

"use server";

import { adminRequest, segment } from "../api";
import { change } from "../change";
import { readText, readTexts, type FormState } from "../form";

function readCategory(data: FormData) {
  return { name: readText(data, "name"), display_order: readText(data, "display_order") || "0" };
}

export async function createCategory(_: FormState, data: FormData): Promise<FormState> {
  return change("The group is saved.", () =>
    adminRequest("skill-categories/", { method: "POST", body: readCategory(data) }),
  );
}

export async function saveCategory(id: number, _: FormState, data: FormData): Promise<FormState> {
  return change("Saved.", () =>
    adminRequest(`skill-categories/${segment(id)}/`, { method: "PATCH", body: readCategory(data) }),
  );
}

export async function deleteCategory(id: number): Promise<FormState> {
  return change("The group is gone.", () =>
    adminRequest(`skill-categories/${segment(id)}/`, { method: "DELETE" }),
  );
}

function readSkill(data: FormData) {
  return {
    ...readTexts(data, ["name", "description", "category"]),
    display_order: readText(data, "display_order") || "0",
  };
}

export async function createSkill(_: FormState, data: FormData): Promise<FormState> {
  return change("The skill is saved.", () =>
    adminRequest("skills/", { method: "POST", body: readSkill(data) }),
  );
}

export async function saveSkill(id: number, _: FormState, data: FormData): Promise<FormState> {
  return change("Saved.", () =>
    adminRequest(`skills/${segment(id)}/`, { method: "PATCH", body: readSkill(data) }),
  );
}

export async function deleteSkill(id: number): Promise<FormState> {
  return change("The skill is gone.", () => adminRequest(`skills/${segment(id)}/`, { method: "DELETE" }));
}

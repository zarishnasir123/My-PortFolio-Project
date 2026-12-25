"use server";

import { adminRequest, segment } from "../api";
import { change } from "../change";
import { readText, readTexts, type FormState } from "../form";

function readEducation(data: FormData) {
  return {
    ...readTexts(data, ["institution", "degree", "field_of_study", "start_year", "end_year", "description"]),
    // An empty number is no number for Django, but the grade may be missing.
    cgpa: readText(data, "cgpa") || null,
    cgpa_scale: readText(data, "cgpa_scale") || "4.00",
    display_order: readText(data, "display_order") || "0",
  };
}

export async function createEducation(_: FormState, data: FormData): Promise<FormState> {
  return change("The entry is saved.", () =>
    adminRequest("education/", { method: "POST", body: readEducation(data) }),
  );
}

export async function saveEducation(id: number, _: FormState, data: FormData): Promise<FormState> {
  return change("Saved.", () =>
    adminRequest(`education/${segment(id)}/`, { method: "PATCH", body: readEducation(data) }),
  );
}

export async function deleteEducation(id: number): Promise<FormState> {
  return change("The entry is gone.", () =>
    adminRequest(`education/${segment(id)}/`, { method: "DELETE" }),
  );
}

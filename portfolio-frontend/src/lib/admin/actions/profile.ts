"use server";

import { adminRequest } from "../api";
import { change } from "../change";
import { readTexts, type FormState } from "../form";

const TEXTS = [
  "full_name",
  "professional_title",
  "short_bio",
  "introduction",
  "email",
  "location",
  "github_url",
  "linkedin_url",
] as const;

export async function saveProfile(_: FormState, data: FormData): Promise<FormState> {
  return change("Saved. The public site is up to date.", () =>
    adminRequest("profile/", { method: "PATCH", body: readTexts(data, TEXTS) }),
  );
}

export async function savePhoto(_: FormState, data: FormData): Promise<FormState> {
  const body = new FormData();
  body.set("photo", data.get("photo") ?? "");
  return change("The photo is saved.", () => adminRequest("profile/photo/", { method: "PUT", body }));
}

export async function deletePhoto(): Promise<FormState> {
  return change("The photo is gone.", () => adminRequest("profile/photo/", { method: "DELETE" }));
}

"use server";

import { adminRequest, segment } from "../api";
import { change } from "../change";
import { readText, readTexts, type FormState } from "../form";

/** The API takes the picture and its texts together. */
export async function addImage(slug: string, _: FormState, data: FormData): Promise<FormState> {
  const body = new FormData();
  body.set("image", data.get("image") ?? "");
  for (const [name, value] of Object.entries(readImageTexts(data))) body.set(name, value);

  return change("The picture is saved.", () =>
    adminRequest(`projects/${segment(slug)}/images/`, { method: "POST", body }),
  );
}

export async function saveImage(slug: string, id: number, _: FormState, data: FormData): Promise<FormState> {
  return change("Saved.", () =>
    adminRequest(`projects/${segment(slug)}/images/${segment(id)}/`, {
      method: "PATCH",
      body: readImageTexts(data),
    }),
  );
}

export async function deleteImage(slug: string, id: number): Promise<FormState> {
  return change("The picture is gone.", () =>
    adminRequest(`projects/${segment(slug)}/images/${segment(id)}/`, { method: "DELETE" }),
  );
}

function readImageTexts(data: FormData) {
  return {
    ...readTexts(data, ["alt_text", "caption"]),
    display_order: readText(data, "display_order") || "0",
  };
}

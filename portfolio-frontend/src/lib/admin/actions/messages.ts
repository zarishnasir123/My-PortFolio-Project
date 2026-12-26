"use server";

import { refresh } from "next/cache";

import { adminRequest, segment } from "../api";
import { failure } from "../change";
import { saved, type FormState } from "../form";

/** Nothing of a message is on the public site, so only the dashboard has to be made anew. */
async function move(
  id: number,
  step: "mark-read" | "archive" | "unarchive",
  message: string,
): Promise<FormState> {
  try {
    await adminRequest(`messages/${segment(id)}/${step}/`, { method: "POST" });
  } catch (error) {
    return failure(error);
  }
  refresh();
  return saved(message);
}

export async function markRead(id: number): Promise<FormState> {
  return move(id, "mark-read", "Marked as read.");
}

export async function archive(id: number): Promise<FormState> {
  return move(id, "archive", "Archived. It is kept.");
}

export async function unarchive(id: number): Promise<FormState> {
  return move(id, "unarchive", "Taken out of the archive.");
}

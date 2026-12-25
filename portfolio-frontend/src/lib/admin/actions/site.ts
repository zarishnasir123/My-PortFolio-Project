"use server";

import { adminRequest } from "../api";
import { change } from "../change";
import type { FormState } from "../form";

/** For changes that were made somewhere else, for example in Django admin. */
export async function updateSite(): Promise<FormState> {
  // Asks for something, so that only the administrator can do this.
  return change("The public site is up to date.", () => adminRequest("profile/"));
}

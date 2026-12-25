"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { login, logout } from "@/lib/api/auth";
import { ApiError, reason } from "@/lib/api/client";
import type { Tokens } from "@/types/admin";

import { failure } from "../change";
import { failed, readText, type FormState } from "../form";
import { REFRESH_COOKIE, endedCookies, sessionCookies } from "../session";

export async function logIn(_: FormState, data: FormData): Promise<FormState> {
  const username = readText(data, "username");
  // A password may start or end with a space.
  const password = String(data.get("password") ?? "");
  if (!username || !password) return failed("Please enter your username and your password.");

  let tokens: Tokens;
  try {
    tokens = await login(username, password);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : null;
    if (status === 401) return failed("This username or password is not right.");
    if (status === 429) return failed("That were too many tries. Please wait an hour.");
    return failure(error);
  }

  const jar = await cookies();
  sessionCookies(tokens).forEach((cookie) => jar.set(cookie));
  redirect("/admin");
}

export async function logOut(): Promise<void> {
  const jar = await cookies();
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  if (refresh) {
    // Whatever Django says, this browser forgets the session.
    await logout(refresh).catch((error) => console.warn(`Logout: ${reason(error)}`));
  }
  endedCookies().forEach((cookie) => jar.set(cookie));
  redirect("/admin/login");
}

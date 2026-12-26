"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { login } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import type { Tokens } from "@/types/admin";

import { failure } from "../change";
import { failed, readText, type FormState } from "../form";
import { sessionCookies } from "../session";

export async function logIn(_: FormState, data: FormData): Promise<FormState> {
  const username = readText(data, "username");
  // A password may start or end with a space.
  const password = String(data.get("password") ?? "");
  if (!username || !password) return failed("Please enter your username and your password.");

  // Vercel writes this header itself, so nobody can send an invented address.
  const visitor = (await headers()).get("x-real-ip");

  let tokens: Tokens;
  try {
    tokens = await login(username, password, visitor);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : null;
    if (status === 401) return failed("This username or password is not right.");
    if (status === 429) return failed("Too many tries. Please wait an hour.");
    if (status !== null && status >= 500) return failed("Django ran into an error. Its log says which one.");
    return failure(error);
  }

  const jar = await cookies();
  sessionCookies(tokens).forEach((cookie) => jar.set(cookie));
  redirect("/admin");
}

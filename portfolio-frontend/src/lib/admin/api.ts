import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { ApiError, request, send, type ApiRequest } from "@/lib/api/client";

import { ACCESS_COOKIE, REFRESH_COOKIE } from "./session";

/** There is no session, or Django does not take its token any more. */
export class SessionEnded extends Error {
  /** Whether the browser still has a token, which then has to go. */
  hasToken: boolean;

  constructor(hasToken: boolean) {
    super("The session has ended.");
    this.name = "SessionEnded";
    this.hasToken = hasToken;
  }
}

type AdminRequest = Omit<ApiRequest, "token">;

/**
 * Sends a request to Django in the name of the administrator. Everything in the dashboard
 * goes through this, so nothing can forget the session.
 */
export function adminRequest<T>(path: string, options?: AdminRequest): Promise<T> {
  return withToken((token) => request<T>(`admin/${path}`, { ...options, token }));
}

/** The same for a picture. */
export function adminSend(path: string): Promise<Response> {
  return withToken((token) => send(`admin/${path}`, { token }));
}

/**
 * What a page of the dashboard shows. Without a session it leads to the login, and what
 * does not exist is a "not found" page.
 */
export async function load<T>(path: string): Promise<T> {
  try {
    return await adminRequest<T>(path);
  } catch (error) {
    if (error instanceof SessionEnded) {
      redirect(error.hasToken ? "/admin/login?ended" : "/admin/login");
    }
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}

/**
 * One part of an address, such as a slug or an id. A browser can call a page or an action
 * with anything, and this keeps it from leading to another address of the API.
 */
export function segment(value: string | number): string {
  if (!/^[\w-]+$/.test(String(value))) notFound();
  return String(value);
}

async function withToken<T>(run: (token: string) => Promise<T>): Promise<T> {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  if (!token) {
    // The proxy tried to renew the session a moment ago, and Django did not answer.
    if (jar.has(REFRESH_COOKIE)) throw new Error("The session could not be renewed.");
    throw new SessionEnded(false);
  }

  try {
    return await run(token);
  } catch (error) {
    // A new password ends every session at once, long before the token runs out.
    if (error instanceof ApiError && error.status === 401) throw new SessionEnded(true);
    throw error;
  }
}

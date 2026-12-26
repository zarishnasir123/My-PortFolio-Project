import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { ApiError, request, send, type ApiRequest } from "@/lib/api/client";

import { ACCESS_COOKIE, REFRESH_COOKIE } from "./session";
import { tokenName } from "./token";

/** There is no session, or Django does not take its token any more. */
export class SessionEnded extends Error {
  /** The name of the refused token. The browser still has it, and it has to go. */
  refused?: string;

  constructor(refused?: string) {
    super("The session has ended.");
    this.name = "SessionEnded";
    this.refused = refused;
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
 * does not exist is a "not found" page, unless the page knows something better.
 */
export async function load<T>(path: string, onMissing: () => never = notFound): Promise<T> {
  try {
    return await adminRequest<T>(path);
  } catch (error) {
    if (error instanceof SessionEnded) {
      redirect(error.refused ? `/admin/login?ended=${error.refused}` : "/admin/login");
    }
    if (error instanceof ApiError && error.status === 404) onMissing();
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
    throw new SessionEnded();
  }

  try {
    return await run(token);
  } catch (error) {
    // A new password ends every session at once, long before the token runs out.
    if (error instanceof ApiError && error.status === 401) throw new SessionEnded(tokenName(token));
    throw error;
  }
}

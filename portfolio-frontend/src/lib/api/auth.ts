import "server-only";

import type { Tokens } from "@/types/admin";

import { request } from "./client";

/** Django takes 20 tries per hour and address, see apps/accounts/views.py. */
export function login(username: string, password: string): Promise<Tokens> {
  return request("auth/login/", { method: "POST", body: { username, password } });
}

/** Swaps a refresh token for a new pair. The old one stops working at once. */
export function refreshTokens(refresh: string): Promise<Tokens> {
  return request("auth/refresh/", { method: "POST", body: { refresh } });
}

/** Ends the session in Django. The access token runs out by itself within 15 minutes. */
export function logout(refresh: string): Promise<void> {
  return request("auth/logout/", { method: "POST", body: { refresh } });
}

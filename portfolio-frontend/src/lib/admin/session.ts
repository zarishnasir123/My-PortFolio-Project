import "server-only";

import type { Tokens } from "@/types/admin";

import { expiresAt } from "./token";

/**
 * The session of the dashboard: the two tokens from Django in two cookies.
 *
 * JavaScript in a page cannot read them (httpOnly), the browser does not send them along
 * when another site posts something (sameSite), and it sends them only to the dashboard
 * (path). Each one disappears when its token runs out.
 */
export const ACCESS_COOKIE = "portfolio_access";
export const REFRESH_COOKIE = "portfolio_refresh";

const OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/admin",
} as const;

export function sessionCookies({ access, refresh }: Tokens) {
  return [
    { name: ACCESS_COOKIE, value: access, expires: expiresAt(access), ...OPTIONS },
    { name: REFRESH_COOKIE, value: refresh, expires: expiresAt(refresh), ...OPTIONS },
  ];
}

/** The same cookies, but gone. The browser wants the same path for that. */
export function endedCookies() {
  return [ACCESS_COOKIE, REFRESH_COOKIE].map((name) => ({ name, value: "", maxAge: 0, ...OPTIONS }));
}

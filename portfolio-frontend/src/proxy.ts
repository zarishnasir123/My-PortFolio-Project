import { NextResponse, type NextRequest } from "next/server";

import { ACCESS_COOKIE, REFRESH_COOKIE, endedCookies, sessionCookies } from "@/lib/admin/session";
import { expiresAt, tokenName } from "@/lib/admin/token";
import { refreshTokens } from "@/lib/api/auth";
import { ApiError, reason } from "@/lib/api/client";
import type { Tokens } from "@/types/admin";

/** Only the dashboard. The public pages stay static files. */
export const config = { matcher: "/admin/:path*" };

const LOGIN = "/admin/login";
const LOGOUT = "/admin/logout";

/** A token is renewed a little early, so that it does not run out on its way to Django. */
const SPARE_MS = 30_000;

/**
 * Earlier for a form. After it Next.js may fetch the next page itself and drop the cookies
 * of that answer, so the tokens must not change there.
 */
const FORM_SPARE_MS = 120_000;

/**
 * Runs before every request to the dashboard. It keeps the session alive, because a page
 * cannot set cookies while it is being made, and sends everybody without one to the login.
 *
 * This is for comfort. The lock is Django: it checks the token of every single request.
 */
export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  // These two bring cookies of their own. A redirect of the login form would never arrive:
  // the browser sends it on to a page that does not know the form.
  if (pathname === LOGOUT || (pathname === LOGIN && request.method !== "GET")) return NextResponse.next();

  const isLogin = pathname === LOGIN;
  const access = request.cookies.get(ACCESS_COOKIE)?.value;

  // Django has refused a token that still looks good, for example after a new password.
  // The address names it, so that no link on another site can end a good session.
  if (isLogin && access && searchParams.get("ended") === tokenName(access)) {
    const response = NextResponse.next();
    endedCookies().forEach((cookie) => response.cookies.set(cookie));
    return response;
  }

  const spare = request.method === "GET" ? SPARE_MS : FORM_SPARE_MS;
  if (access && expiresAt(access) > Date.now() + spare) {
    return isLogin ? NextResponse.redirect(new URL("/admin", request.url)) : NextResponse.next();
  }

  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  let tokens: Tokens | null = null;
  try {
    if (refresh) tokens = await renew(refresh);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) {
      // Nobody knows whether the session is still good. The page will say that Django is away.
      console.warn(`The session could not be renewed. ${reason(error)}`);
      return NextResponse.next();
    }
  }

  if (!tokens) {
    // An action answers for itself. A redirect would send the form on to the login page.
    // Without the refused token it says that the session has ended.
    if (isLogin || request.method !== "GET") {
      request.cookies.delete(REFRESH_COOKIE);
      return NextResponse.next({ request: { headers: request.headers } });
    }
    return NextResponse.redirect(new URL(LOGIN, request.url));
  }

  const cookies = sessionCookies(tokens);
  // For the page that is made now, and for the browser.
  cookies.forEach(({ name, value }) => request.cookies.set(name, value));
  const response = isLogin
    ? NextResponse.redirect(new URL("/admin", request.url))
    : NextResponse.next({ request: { headers: request.headers } });
  cookies.forEach((cookie) => response.cookies.set(cookie));
  return response;
}

/** How long requests that were sent with the old token still get the new pair. */
const MEMORY_MS = 60_000;
const renewals = new Map<string, Promise<Tokens>>();

/** Django takes a refresh token only once, so requests that come together share one answer. */
function renew(refresh: string): Promise<Tokens> {
  const running = renewals.get(refresh);
  if (running) return running;

  const renewal = refreshTokens(refresh);
  renewals.set(refresh, renewal);
  const forget = () => renewals.delete(refresh);
  renewal.then(() => setTimeout(forget, MEMORY_MS), forget);
  return renewal;
}

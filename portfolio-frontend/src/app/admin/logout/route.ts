import { NextResponse, type NextRequest } from "next/server";

import { REFRESH_COOKIE, endedCookies } from "@/lib/admin/session";
import { logout } from "@/lib/api/auth";
import { ApiError, reason } from "@/lib/api/client";

const NOT_HEARD =
  "You are logged out in this browser. But Django did not answer, so the session itself can " +
  "live on until 24 hours after the login. A new password ends it at once.";

/**
 * Ends the session, in Django and in this browser.
 *
 * "Log out" is a plain form that comes here, and not an action. After an action the same
 * document stays, with the last pages of the dashboard hidden in it.
 */
export async function POST(request: NextRequest) {
  // Next.js checks where an action comes from, but not a request like this one. A form on
  // another site may not end the session. Only very old browsers do not say it.
  const from = request.headers.get("sec-fetch-site") ?? "same-origin";
  if (from !== "same-origin") return new NextResponse(null, { status: 403 });

  // 303 makes the browser ask for the login page with GET.
  let response = new NextResponse(null, { status: 303, headers: { Location: "/admin/login" } });
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  try {
    if (refresh) await logout(refresh);
  } catch (error) {
    console.warn(`Logout: ${reason(error)}`);
    // 401 means that this token was dead already.
    if (!(error instanceof ApiError && error.status === 401)) {
      response = new NextResponse(NOT_HEARD, { status: 503 });
    }
  }

  // Whatever Django says, this browser forgets the session.
  endedCookies().forEach((cookie) => response.cookies.set(cookie));
  return response;
}

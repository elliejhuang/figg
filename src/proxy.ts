import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/token";
import { passcodeMatches, unlockSearch } from "@/lib/passcode";

/**
 * With ACCOUNTS=on, everyone signs in and this only sends people without a session to do so. Whether the session is real,
 * and whose things it opens, is checked where the data is read (lib/auth/me).
 *
 * Without it, a single shared passcode in front of everything: one person's table. Deployed, it sits on a public URL with full read/write and a photo-upload
 * endpoint, so "nobody will guess the address" is the only thing standing
 * between a stranger and your recipes. One passcode, entered once per device
 * and remembered for a year, closes that without turning this into a product
 * with a login.
 *
 * Leave APP_PASSCODE unset and the gate disappears entirely, which is what
 * happens in local development.
 */
export const COOKIE = "rb_pass";

export function proxy(request: NextRequest) {
  if (process.env.ACCOUNTS === "on") return needSession(request);

  const passcode = process.env.APP_PASSCODE;
  if (!passcode) return;

  const { pathname } = request.nextUrl;
  if (pathname === "/unlock") return;
  // Vercel Cron can't hold the passcode cookie; the route checks CRON_SECRET.
  if (pathname === "/api/keepalive") return;
  // Claude can't hold the cookie either; the route checks MCP_TOKEN and refuses everyone without it.
  if (pathname === "/api/mcp") return;
  // Connectors look here for sign-in details; a plain 404 beats a redirect to the lock screen.
  if (pathname.startsWith("/.well-known/")) return;

  const given = request.cookies.get(COOKIE)?.value;
  if (given !== undefined && passcodeMatches(given, passcode)) return;

  const url = request.nextUrl.clone();
  url.pathname = "/unlock";
  // Come back to whatever was being asked for.
  // Keep the query string too — "/?view=week" shouldn't come back as "/".
  url.search = unlockSearch(pathname, request.nextUrl.search);
  return NextResponse.redirect(url);
}

function needSession(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/sign-in" || pathname === "/api/keepalive") return;
  if (request.cookies.has(SESSION_COOKIE)) return;
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const url = request.nextUrl.clone();
  url.pathname = "/sign-in";
  url.search = unlockSearch(pathname, search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    /*
     * Everything except Next's own assets and the icons — a locked padlock
     * screen should still look like the app, and the manifest has to be
     * readable for "Add to Home Screen" to offer the right name and icon.
     */
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest).*)",
  ],
};

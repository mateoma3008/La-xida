import { NextResponse, type NextRequest } from "next/server";
import { authMode } from "@/server/env";
import { SESSION_COOKIE, verifySession } from "@/server/session";

/**
 * Route protection (optimistic check). Every API handler also calls
 * requireSession() so data is never served on the proxy check alone.
 */

const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/auth/google/start", "/api/auth/google/callback"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");

  // CSRF defence: state-changing API calls must come from this same site.
  if (isApi && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    const fetchSite = req.headers.get("sec-fetch-site");
    const crossOrigin = origin ? new URL(origin).host !== host : fetchSite === "cross-site";
    if (crossOrigin) return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
  }

  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();

  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session || authMode().open) return NextResponse.next();

  if (isApi) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)"],
};

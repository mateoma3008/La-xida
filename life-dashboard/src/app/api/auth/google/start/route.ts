import { NextResponse } from "next/server";
import { getSession } from "@/server/auth";
import { randomToken, sha256base64url } from "@/server/crypto";
import { authMode, googleConfigured } from "@/server/env";
import { buildAuthUrl, FEATURES, redirectUri, SCOPES, type Feature } from "@/server/google/oauth";
import { route } from "@/server/http";
import { cookieOptions, OAUTH_COOKIE, signShortLived } from "@/server/session";

const safePath = (p: string | null, fallback: string) => (p && p.startsWith("/") && !p.startsWith("//") ? p : fallback);

/**
 * GET /api/auth/google/start?intent=login
 * GET /api/auth/google/start?intent=connect&features=calendar,gmail,health&returnTo=/ajustes
 */
export const GET = route(async (req) => {
  const params = req.nextUrl.searchParams;
  const intent = params.get("intent") === "login" ? "login" : "connect";
  const returnTo = safePath(params.get("returnTo"), intent === "login" ? "/" : "/ajustes?tab=integraciones");
  const fail = (code: string) => NextResponse.redirect(new URL(`${intent === "login" ? "/login" : "/ajustes"}?error=${code}`, req.url));

  if (!googleConfigured()) return fail("google_not_configured");
  if (intent === "login" && !authMode().google) return fail("google_login_disabled");

  const scopes: string[] = [...SCOPES.base];
  if (intent === "connect") {
    const session = await getSession();
    if (!session) return NextResponse.redirect(new URL("/login", req.url));
    const features = (params.get("features") ?? "calendar").split(",").filter((f): f is Feature => FEATURES.includes(f as Feature));
    for (const f of features.length ? features : (["calendar"] as Feature[])) scopes.push(...SCOPES[f]);
  }

  const state = randomToken(24);
  const verifier = randomToken(48);
  const redirect = redirectUri(req);
  const url = buildAuthUrl({
    scopes,
    state,
    codeChallenge: sha256base64url(verifier),
    redirectUri: redirect,
    offline: intent === "connect",
  });
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_COOKIE, await signShortLived({ state, verifier, intent, returnTo, redirect }), cookieOptions(600));
  return res;
});

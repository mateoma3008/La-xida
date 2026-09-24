import { NextResponse } from "next/server";
import { ensureUser, getSession } from "@/server/auth";
import { safeEqual } from "@/server/crypto";
import { env } from "@/server/env";
import { saveGoogleTokens } from "@/server/google/client";
import { exchangeCode, OAuthError, readIdToken } from "@/server/google/oauth";
import { route } from "@/server/http";
import { cookieOptions, OAUTH_COOKIE, SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifyShortLived } from "@/server/session";

export const GET = route(async (req) => {
  const params = req.nextUrl.searchParams;
  const saved = await verifyShortLived(req.cookies.get(OAUTH_COOKIE)?.value);
  const intent = saved?.intent === "login" ? "login" : "connect";
  const back = (path: string) => {
    const res = NextResponse.redirect(new URL(path, req.url));
    res.cookies.set(OAUTH_COOKIE, "", cookieOptions(0));
    return res;
  };
  const fail = (code: string) => back(`${intent === "login" ? "/login" : "/ajustes"}?tab=integraciones&error=${code}`);

  if (params.get("error")) return fail(params.get("error") === "access_denied" ? "access_denied" : "oauth_error");
  const code = params.get("code");
  const state = params.get("state");
  if (!saved || !code || !state || !safeEqual(state, saved.state)) return fail("invalid_state");

  try {
    const tokens = await exchangeCode(code, saved.verifier, saved.redirect);
    const profile = readIdToken(tokens.id_token);

    if (intent === "login") {
      if (!profile.emailVerified || !env.allowedEmails.includes(profile.email)) return fail("email_not_allowed");
      const user = await ensureUser(profile.email, profile.name);
      const res = back(saved.returnTo);
      res.cookies.set(SESSION_COOKIE, await signSession({ userId: user.id, email: user.email }), cookieOptions(SESSION_MAX_AGE));
      return res;
    }

    const session = await getSession();
    if (!session) return back("/login");
    await saveGoogleTokens(session.userId, tokens, profile.email);
    const sep = saved.returnTo.includes("?") ? "&" : "?";
    return back(`${saved.returnTo}${sep}connected=google`);
  } catch (err) {
    console.error("[oauth] callback failed", err instanceof OAuthError ? err.code : err);
    return fail("token_exchange");
  }
});

import "server-only";
import type { NextRequest } from "next/server";
import { env } from "../env";

/**
 * Minimal Google OAuth 2.0 (authorization code + PKCE) using plain fetch.
 * Scopes are the narrowest ones that support each feature.
 */

export const SCOPES = {
  base: ["openid", "email", "profile"],
  // Read/write events on your calendars + read the list of calendars. Nothing else.
  calendar: [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  ],
  // Headers + labels only (subject, from, date). The email body is never accessible.
  gmail: ["https://www.googleapis.com/auth/gmail.metadata"],
  // Google Health API (successor of the Fitbit Web API) — read-only.
  health: [
    "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly",
    "https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly",
    "https://www.googleapis.com/auth/googlehealth.sleep.readonly",
  ],
} as const;

export type Feature = "calendar" | "gmail" | "health";
export const FEATURES: Feature[] = ["calendar", "gmail", "health"];

export function hasFeature(scopes: string, feature: Feature): boolean {
  const granted = new Set(scopes.split(/\s+/));
  // Health: any of its scopes is enough to try; missing ones are reported per data type.
  if (feature === "health") return SCOPES.health.some((s) => granted.has(s));
  return SCOPES[feature].every((s) => granted.has(s));
}

export function redirectUri(req: NextRequest): string {
  const base =
    env.appUrl ??
    (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : req.nextUrl.origin);
  return `${base}/api/auth/google/callback`;
}

export function buildAuthUrl(opts: {
  scopes: string[];
  state: string;
  codeChallenge: string;
  redirectUri: string;
  offline: boolean;
  loginHint?: string;
}): string {
  const params = new URLSearchParams({
    client_id: env.google.clientId!,
    redirect_uri: opts.redirectUri,
    response_type: "code",
    scope: opts.scopes.join(" "),
    state: opts.state,
    code_challenge: opts.codeChallenge,
    code_challenge_method: "S256",
    include_granted_scopes: "true",
  });
  if (opts.offline) {
    params.set("access_type", "offline");
    params.set("prompt", "consent");
  } else {
    params.set("prompt", "select_account");
  }
  if (opts.loginHint) params.set("login_hint", opts.loginHint);
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export type TokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  token_type: string;
  id_token?: string;
};

export class OAuthError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.google.clientId!, client_secret: env.google.clientSecret!, ...body }),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new OAuthError(data.error_description ?? "Error de OAuth", data.error ?? "oauth_error");
  return data as TokenResponse;
}

export const exchangeCode = (code: string, verifier: string, redirect: string) =>
  tokenRequest({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirect });

export const refreshAccessToken = (refreshToken: string) =>
  tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });

export async function revokeToken(token: string): Promise<void> {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  }).catch(() => undefined);
}

/**
 * The id_token comes straight from Google's token endpoint over TLS, so its
 * claims can be read without re-verifying the signature (per Google's docs).
 * We still check audience, issuer and expiry.
 */
export function readIdToken(idToken?: string): { email: string; name: string | null; emailVerified: boolean } {
  if (!idToken) throw new OAuthError("Google no devolvió id_token", "no_id_token");
  const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
  if (payload.aud !== env.google.clientId) throw new OAuthError("id_token con audiencia incorrecta", "bad_aud");
  if (!["accounts.google.com", "https://accounts.google.com"].includes(payload.iss)) {
    throw new OAuthError("id_token con emisor incorrecto", "bad_iss");
  }
  if (typeof payload.exp !== "number" || payload.exp * 1000 < Date.now()) throw new OAuthError("id_token caducado", "expired");
  return { email: String(payload.email).toLowerCase(), name: payload.name ?? null, emailVerified: Boolean(payload.email_verified) };
}

import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Server-side configuration. Everything secret is read here and never
 * leaves the server (no NEXT_PUBLIC_ variables anywhere in the app).
 */

const isProd = process.env.NODE_ENV === "production";
export const DATA_DIR = path.join(process.cwd(), ".data");

/** Local-only convenience: generate a random secret once and keep it in .data/ (gitignored). */
function devSecret(name: string): string {
  const file = path.join(DATA_DIR, "dev-secrets.json");
  let secrets: Record<string, string> = {};
  try {
    secrets = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    /* first run */
  }
  if (!secrets[name]) {
    secrets[name] = crypto.randomBytes(32).toString("base64url");
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(secrets, null, 2), { mode: 0o600 });
  }
  return secrets[name];
}

function secret(name: "SESSION_SECRET" | "ENCRYPTION_KEY"): string {
  const value = process.env[name];
  if (value && value.length >= 32) return value;
  if (isProd) throw new Error(`${name} debe estar definida (mínimo 32 caracteres) en producción.`);
  return devSecret(name);
}

const list = (v?: string) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export const env = {
  isProd,
  get sessionSecret() {
    return secret("SESSION_SECRET");
  },
  get encryptionKey() {
    return secret("ENCRYPTION_KEY");
  },
  appPassword: process.env.APP_PASSWORD || undefined,
  allowedEmails: list(process.env.ALLOWED_EMAILS),
  databaseUrl: process.env.DATABASE_URL || undefined,
  appUrl: process.env.APP_URL?.replace(/\/$/, "") || undefined,
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || undefined,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || undefined,
  },
  alphaVantageKey: process.env.ALPHA_VANTAGE_API_KEY || undefined,
  priceCacheMinutes: Math.max(5, Number(process.env.PRICE_CACHE_MINUTES) || 60),
  ai: {
    provider: (process.env.AI_PROVIDER || "").toLowerCase() as "" | "gemini" | "openai",
    geminiKey: process.env.GEMINI_API_KEY || undefined,
    openaiKey: process.env.OPENAI_API_KEY || undefined,
    model: process.env.AI_MODEL || undefined,
    dailyLimit: Math.max(1, Number(process.env.AI_DAILY_LIMIT) || 50),
  },
};

export const googleConfigured = () => Boolean(env.google.clientId && env.google.clientSecret);

export function aiConfigured(): boolean {
  if (env.ai.provider === "gemini") return Boolean(env.ai.geminiKey);
  if (env.ai.provider === "openai") return Boolean(env.ai.openaiKey);
  return false;
}

/** The email that owns the data when logging in with the password. */
export const ownerEmail = () => env.allowedEmails[0] ?? "owner@local";

export type AuthMode = {
  password: boolean;
  google: boolean;
  /** Development only: no auth method configured → app is open on localhost. */
  open: boolean;
  misconfigured: boolean;
};

export function authMode(): AuthMode {
  const password = Boolean(env.appPassword);
  const google = googleConfigured() && env.allowedEmails.length > 0;
  const none = !password && !google;
  return { password, google, open: none && !isProd, misconfigured: none && isProd };
}

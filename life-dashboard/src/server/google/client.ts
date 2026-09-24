import "server-only";
import { and, eq } from "drizzle-orm";
import { decrypt, encrypt } from "../crypto";
import { getDb, schema } from "../db";
import type { IntegrationRow } from "../db/schema";
import { HttpError } from "../http";
import { hasFeature, OAuthError, refreshAccessToken, revokeToken, type Feature, type TokenResponse } from "./oauth";

const PROVIDER = "google";

export async function getGoogleIntegration(userId: string): Promise<IntegrationRow | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.integrations)
    .where(and(eq(schema.integrations.userId, userId), eq(schema.integrations.provider, PROVIDER)));
  return row ?? null;
}

export async function saveGoogleTokens(userId: string, tokens: TokenResponse, email: string) {
  const db = await getDb();
  const existing = await getGoogleIntegration(userId);
  // include_granted_scopes=true → Google returns the union of granted scopes.
  const scopes = Array.from(new Set(tokens.scope.split(/\s+/).filter(Boolean))).join(" ");
  const values = {
    accountEmail: email,
    scopes,
    accessTokenEnc: encrypt(tokens.access_token),
    // Google only returns a refresh token on consent; keep the previous one otherwise.
    refreshTokenEnc: tokens.refresh_token ? encrypt(tokens.refresh_token) : (existing?.refreshTokenEnc ?? null),
    expiresAt: new Date(Date.now() + tokens.expires_in * 1000),
    status: "connected",
    updatedAt: new Date(),
  };
  if (existing) {
    await db.update(schema.integrations).set(values).where(eq(schema.integrations.id, existing.id));
  } else {
    await db.insert(schema.integrations).values({ userId, provider: PROVIDER, ...values });
  }
}

export async function disconnectGoogle(userId: string) {
  const row = await getGoogleIntegration(userId);
  if (!row) return;
  // Revoking the refresh token removes the whole grant on Google's side.
  const token = row.refreshTokenEnc ?? row.accessTokenEnc;
  if (token) {
    try {
      await revokeToken(decrypt(token));
    } catch {
      /* token unreadable or already revoked: deleting the row is enough */
    }
  }
  const db = await getDb();
  await db.delete(schema.integrations).where(eq(schema.integrations.id, row.id));
  clearUserCaches(userId);
}

async function markError(id: string) {
  const db = await getDb();
  await db.update(schema.integrations).set({ status: "error", updatedAt: new Date() }).where(eq(schema.integrations.id, id));
}

/** Returns a valid access token, refreshing it when it's about to expire. */
async function accessToken(userId: string, feature: Feature, forceRefresh = false): Promise<string> {
  const row = await getGoogleIntegration(userId);
  if (!row) throw new HttpError(409, "Google no está conectado", "google_not_connected");
  if (!hasFeature(row.scopes, feature)) throw new HttpError(409, "Falta el permiso de Google para esta función", "missing_scope");
  if (row.status === "error") throw new HttpError(409, "Hay que volver a conectar Google", "google_reauth");

  const fresh = row.expiresAt && row.expiresAt.getTime() - Date.now() > 60_000;
  if (!forceRefresh && fresh && row.accessTokenEnc) {
    try {
      return decrypt(row.accessTokenEnc);
    } catch {
      /* fall through to refresh */
    }
  }
  if (!row.refreshTokenEnc) {
    await markError(row.id);
    throw new HttpError(409, "Hay que volver a conectar Google", "google_reauth");
  }
  try {
    const tokens = await refreshAccessToken(decrypt(row.refreshTokenEnc));
    const db = await getDb();
    await db
      .update(schema.integrations)
      .set({
        accessTokenEnc: encrypt(tokens.access_token),
        expiresAt: new Date(Date.now() + tokens.expires_in * 1000),
        ...(tokens.refresh_token ? { refreshTokenEnc: encrypt(tokens.refresh_token) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.integrations.id, row.id));
    return tokens.access_token;
  } catch (err) {
    if (err instanceof OAuthError && err.code === "invalid_grant") {
      await markError(row.id);
      throw new HttpError(409, "El acceso a Google caducó o fue revocado. Vuelve a conectar.", "google_reauth");
    }
    throw new HttpError(502, "No se pudo contactar con Google", "google_unavailable");
  }
}

export class GoogleApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Authenticated call to a Google API. Retries once with a refreshed token on 401. */
export async function googleFetch<T>(userId: string, feature: Feature, url: string, init: RequestInit = {}): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await accessToken(userId, feature, attempt > 0);
    const res = await fetch(url, {
      ...init,
      cache: "no-store",
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
    });
    if (res.status === 401 && attempt === 0) continue;
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new GoogleApiError(res.status, data?.error?.message ?? `Google respondió ${res.status}`);
    return data as T;
  }
  throw new HttpError(409, "Hay que volver a conectar Google", "google_reauth");
}

/* ── tiny in-memory TTL cache, per server instance ─────────────────────── */

const cache = new Map<string, { expires: number; value: unknown }>();

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const value = await load();
  cache.set(key, { value, expires: Date.now() + ttlMs });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return value;
}

export function clearUserCaches(userId: string, prefix = "") {
  for (const key of cache.keys()) if (key.startsWith(`${userId}|${prefix}`)) cache.delete(key);
}

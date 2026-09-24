import "server-only";
import type { IntegrationsStatus } from "@/types";
import { aiConfigured, authMode, env, googleConfigured } from "../env";
import { getGoogleIntegration } from "../google/client";
import { hasFeature } from "../google/oauth";
import { getSettings } from "./settings";

export async function integrationsStatus(userId: string): Promise<IntegrationsStatus> {
  const [google, settings] = await Promise.all([getGoogleIntegration(userId), getSettings(userId)]);
  const mode = authMode();
  return {
    auth: { password: mode.password, google: mode.google, open: mode.open },
    google: {
      configured: googleConfigured(),
      connected: Boolean(google),
      status: google ? (google.status === "error" ? "error" : "connected") : "disconnected",
      email: google?.accountEmail ?? null,
      connectedAt: google?.createdAt.toISOString() ?? null,
      scopes: {
        calendar: google ? hasFeature(google.scopes, "calendar") : false,
        gmail: google ? hasFeature(google.scopes, "gmail") : false,
        health: google ? hasFeature(google.scopes, "health") : false,
      },
    },
    finance: { provider: "Alpha Vantage", configured: Boolean(env.alphaVantageKey) },
    ai: { configured: aiConfigured(), provider: aiConfigured() ? env.ai.provider : null, enabled: settings.aiEnabled },
    database: env.databaseUrl ? "postgres" : "pglite",
  };
}

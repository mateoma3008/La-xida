import { requireSession } from "@/server/auth";
import { getGoogleIntegration } from "@/server/google/client";
import { fitnessSummary } from "@/server/google/health";
import { hasFeature } from "@/server/google/oauth";
import { HttpError, json, route } from "@/server/http";
import { getSettings } from "@/server/services/settings";
import type { FitnessSummary } from "@/types";

const empty = (status: FitnessSummary["status"], error?: string): FitnessSummary => ({
  connected: false,
  status,
  error,
  today: null,
  week: [],
  restingHeartRate: null,
  sleep: null,
  exercises: [],
  unavailable: [],
  fetchedAt: new Date().toISOString(),
});

/** Real device data only (Google Health API). Never mocked. */
export const GET = route(async () => {
  const { userId } = await requireSession();
  const integration = await getGoogleIntegration(userId);
  if (!integration || !hasFeature(integration.scopes, "health")) return json(empty("not_connected"));
  try {
    const settings = await getSettings(userId);
    return json(await fitnessSummary(userId, settings.timezone));
  } catch (err) {
    if (err instanceof HttpError) return json(empty("error", err.message));
    throw err;
  }
});

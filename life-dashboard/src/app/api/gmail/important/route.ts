import { requireSession } from "@/server/auth";
import { getGoogleIntegration } from "@/server/google/client";
import { importantEmails } from "@/server/google/gmail";
import { hasFeature } from "@/server/google/oauth";
import { json, route } from "@/server/http";
import { getSettings } from "@/server/services/settings";

export const GET = route(async () => {
  const { userId } = await requireSession();
  const [integration, settings] = await Promise.all([getGoogleIntegration(userId), getSettings(userId)]);
  if (!integration || !hasFeature(integration.scopes, "gmail")) return json({ status: "not_connected", emails: [] });
  if (!settings.gmailEnabled) return json({ status: "disabled", emails: [] });
  if (integration.status === "error") return json({ status: "error", emails: [] });
  return json({ status: "connected", emails: await importantEmails(userId, integration.accountEmail) });
});

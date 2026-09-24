import { requireSession } from "@/server/auth";
import { json, route } from "@/server/http";
import { getSettings } from "@/server/services/settings";
import { integrationsStatus } from "@/server/services/status";

export const GET = route(async () => {
  const session = await requireSession();
  const [settings, integrations] = await Promise.all([getSettings(session.userId), integrationsStatus(session.userId)]);
  return json({ email: session.email, settings, integrations });
});

import { requireSession } from "@/server/auth";
import { clearUserCaches } from "@/server/google/client";
import { json, parseBody, route } from "@/server/http";
import { settingsPatchSchema, updateSettings } from "@/server/services/settings";

export const PATCH = route(async (req) => {
  const { userId } = await requireSession();
  const patch = await parseBody(req, settingsPatchSchema);
  const settings = await updateSettings(userId, patch);
  if (patch.visibleCalendars !== undefined || patch.timezone) clearUserCaches(userId, "cal");
  return json(settings);
});

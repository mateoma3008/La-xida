import { z } from "zod";
import { aiParse } from "@/server/ai/parse";
import { requireSession } from "@/server/auth";
import { HttpError, json, parseBody, route } from "@/server/http";
import { getSettings } from "@/server/services/settings";

/** Explicit, user-triggered only. Sends just the command text to the AI provider. */
export const POST = route(async (req) => {
  const { userId } = await requireSession();
  const settings = await getSettings(userId);
  if (!settings.aiEnabled) throw new HttpError(403, "La IA está desactivada en Ajustes");
  const { text } = await parseBody(req, z.object({ text: z.string().trim().min(2).max(300) }));
  return json(await aiParse(text, settings.timezone));
});

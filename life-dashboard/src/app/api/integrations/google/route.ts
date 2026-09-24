import { requireSession } from "@/server/auth";
import { disconnectGoogle } from "@/server/google/client";
import { json, route } from "@/server/http";

/** Revokes the Google grant (Calendar, Gmail and Health at once) and deletes stored tokens. */
export const DELETE = route(async () => {
  const { userId } = await requireSession();
  await disconnectGoogle(userId);
  return json({ ok: true });
});

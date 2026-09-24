import { requireSession } from "@/server/auth";
import { clearUserCaches } from "@/server/google/client";
import { json, route } from "@/server/http";

/** "Sincronizar ahora": drop server caches so the next read goes to Google. */
export const POST = route(async () => {
  const { userId } = await requireSession();
  clearUserCaches(userId);
  return json({ ok: true, syncedAt: new Date().toISOString() });
});

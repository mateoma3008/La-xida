import { z } from "zod";
import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { reorderTasks } from "@/server/services/records";

export const POST = route(async (req) => {
  const { userId } = await requireSession();
  const { ids } = await parseBody(req, z.object({ ids: z.array(z.string().uuid()).max(1000) }));
  await reorderTasks(userId, ids);
  return json({ ok: true });
});

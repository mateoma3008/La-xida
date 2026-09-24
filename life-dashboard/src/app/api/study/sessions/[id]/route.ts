import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { deleteSession, sessionSchema, updateSession } from "@/server/services/records";

type Ctx = RouteContext<"/api/study/sessions/[id]">;

export const PATCH = route(async (req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  return json(await updateSession(userId, id, await parseBody(req, sessionSchema.partial())));
});

export const DELETE = route(async (_req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  await deleteSession(userId, id);
  return json({ ok: true });
});

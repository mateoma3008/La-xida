import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { deletePosition, positionSchema, updatePosition } from "@/server/services/records";

type Ctx = RouteContext<"/api/portfolio/positions/[id]">;

export const PATCH = route(async (req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  return json(await updatePosition(userId, id, await parseBody(req, positionSchema.partial())));
});

export const DELETE = route(async (_req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  await deletePosition(userId, id);
  return json({ ok: true });
});

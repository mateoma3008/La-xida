import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { deleteTask, taskSchema, updateTask } from "@/server/services/records";

type Ctx = RouteContext<"/api/tasks/[id]">;

export const PATCH = route(async (req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  return json(await updateTask(userId, id, await parseBody(req, taskSchema.partial())));
});

export const DELETE = route(async (_req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  await deleteTask(userId, id);
  return json({ ok: true });
});

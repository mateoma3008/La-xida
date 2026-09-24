import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { deleteSubject, subjectSchema, updateSubject } from "@/server/services/records";

type Ctx = RouteContext<"/api/study/subjects/[id]">;

export const PATCH = route(async (req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  await updateSubject(userId, id, await parseBody(req, subjectSchema.partial()));
  return json({ ok: true });
});

export const DELETE = route(async (_req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  await deleteSubject(userId, id);
  return json({ ok: true });
});

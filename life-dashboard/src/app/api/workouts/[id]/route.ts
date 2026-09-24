import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { deleteWorkout, updateWorkout, workoutSchema } from "@/server/services/records";

type Ctx = RouteContext<"/api/workouts/[id]">;

export const PATCH = route(async (req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  return json(await updateWorkout(userId, id, await parseBody(req, workoutSchema.partial())));
});

export const DELETE = route(async (_req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  await deleteWorkout(userId, id);
  return json({ ok: true });
});

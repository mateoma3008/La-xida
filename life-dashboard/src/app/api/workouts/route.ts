import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { createWorkout, listWorkouts, workoutSchema } from "@/server/services/records";

export const GET = route(async (req) => {
  const { userId } = await requireSession();
  const sp = req.nextUrl.searchParams;
  return json({ workouts: await listWorkouts(userId, sp.get("from") ?? undefined, sp.get("to") ?? undefined) });
});

export const POST = route(async (req) => {
  const { userId } = await requireSession();
  return json(await createWorkout(userId, await parseBody(req, workoutSchema)), { status: 201 });
});

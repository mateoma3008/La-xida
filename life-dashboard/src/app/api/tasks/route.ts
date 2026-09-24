import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { createTask, listTasks, taskSchema } from "@/server/services/records";

export const GET = route(async () => {
  const { userId } = await requireSession();
  return json({ tasks: await listTasks(userId) });
});

export const POST = route(async (req) => {
  const { userId } = await requireSession();
  return json(await createTask(userId, await parseBody(req, taskSchema)), { status: 201 });
});

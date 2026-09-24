import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { createPosition, positionSchema } from "@/server/services/records";

export const POST = route(async (req) => {
  const { userId } = await requireSession();
  return json(await createPosition(userId, await parseBody(req, positionSchema)), { status: 201 });
});

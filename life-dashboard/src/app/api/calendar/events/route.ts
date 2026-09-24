import { requireSession } from "@/server/auth";
import { createEvent } from "@/server/google/calendar";
import { json, parseBody, route } from "@/server/http";
import { eventInputSchema } from "@/server/schemas";

/** Creates the event in Google Calendar (events.insert). Nothing is duplicated locally. */
export const POST = route(async (req) => {
  const { userId } = await requireSession();
  const input = await parseBody(req, eventInputSchema);
  return json(await createEvent(userId, input), { status: 201 });
});

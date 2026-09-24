import { requireSession } from "@/server/auth";
import { createEvent } from "@/server/google/calendar";
import { json, parseBody, route } from "@/server/http";
import { eventInputSchema } from "@/server/schemas";
import { getTask, updateTask } from "@/server/services/records";

/** Converts a task into a Google Calendar event and links both (the task stays). */
export const POST = route(async (req, ctx: RouteContext<"/api/tasks/[id]/to-event">) => {
  const { userId } = await requireSession();
  const { id } = await ctx.params;
  const task = await getTask(userId, id);
  const input = await parseBody(req, eventInputSchema);
  const event = await createEvent(userId, { ...input, category: input.category ?? task.category });
  const updated = await updateTask(userId, id, { googleEventId: event.id, googleCalendarId: event.calendarId });
  return json({ task: updated, event }, { status: 201 });
});

import { requireSession } from "@/server/auth";
import { deleteEvent, updateEvent } from "@/server/google/calendar";
import { HttpError, json, parseBody, route } from "@/server/http";
import { eventInputSchema } from "@/server/schemas";

type Ctx = RouteContext<"/api/calendar/events/[eventId]">;

function calendarId(req: { nextUrl: URL }) {
  const id = req.nextUrl.searchParams.get("calendarId");
  if (!id) throw new HttpError(400, "Falta calendarId");
  return id;
}

export const PATCH = route(async (req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { eventId } = await ctx.params;
  const input = await parseBody(req, eventInputSchema);
  return json(await updateEvent(userId, calendarId(req), eventId, input));
});

export const DELETE = route(async (req, ctx: Ctx) => {
  const { userId } = await requireSession();
  const { eventId } = await ctx.params;
  await deleteEvent(userId, calendarId(req), eventId);
  return json({ ok: true });
});

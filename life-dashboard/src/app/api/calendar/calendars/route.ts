import { requireSession } from "@/server/auth";
import { listCalendars } from "@/server/google/calendar";
import { json, route } from "@/server/http";

export const GET = route(async () => {
  const { userId } = await requireSession();
  return json({ calendars: await listCalendars(userId) });
});

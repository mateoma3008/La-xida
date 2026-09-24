import { requireSession } from "@/server/auth";
import { isoParam, json, route } from "@/server/http";
import { getAgenda } from "@/server/services/agenda";

/** GET /api/agenda?from=ISO&to=ISO — merged, chronological feed. */
export const GET = route(async (req) => {
  const { userId } = await requireSession();
  return json(await getAgenda(userId, isoParam(req, "from"), isoParam(req, "to"), req.nextUrl.searchParams.get("tz")));
});

import { requireSession } from "@/server/auth";
import { getPortfolio } from "@/server/finance/portfolio";
import { json, route } from "@/server/http";

/** GET /api/portfolio[?refresh=1] — positions + cached quotes + summary. */
export const GET = route(async (req) => {
  const { userId } = await requireSession();
  return json(await getPortfolio(userId, req.nextUrl.searchParams.get("refresh") === "1"));
});

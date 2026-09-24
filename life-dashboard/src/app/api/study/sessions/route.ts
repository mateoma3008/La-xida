import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { createSession, listSessions, sessionSchema } from "@/server/services/records";

export const GET = route(async (req) => {
  const { userId } = await requireSession();
  const sp = req.nextUrl.searchParams;
  return json({ sessions: await listSessions(userId, sp.get("from") ?? undefined, sp.get("to") ?? undefined) });
});

export const POST = route(async (req) => {
  const { userId } = await requireSession();
  return json(await createSession(userId, await parseBody(req, sessionSchema)), { status: 201 });
});

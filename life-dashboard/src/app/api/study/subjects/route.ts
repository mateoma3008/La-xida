import { requireSession } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { createSubject, listSubjects, subjectSchema } from "@/server/services/records";

export const GET = route(async () => {
  const { userId } = await requireSession();
  return json({ subjects: await listSubjects(userId) });
});

export const POST = route(async (req) => {
  const { userId } = await requireSession();
  const id = await createSubject(userId, await parseBody(req, subjectSchema));
  return json({ id }, { status: 201 });
});

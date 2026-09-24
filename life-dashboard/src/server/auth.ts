import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb, schema } from "./db";
import { authMode, ownerEmail } from "./env";
import { HttpError } from "./http";
import { SESSION_COOKIE, verifySession, type Session } from "./session";

const knownUsers = new Set<string>();
let openModeSession: Session | null = null;

export async function ensureUser(email: string, name?: string | null) {
  const db = await getDb();
  const normalized = email.toLowerCase();
  const [row] = await db
    .insert(schema.users)
    .values({ email: normalized, name: name ?? null })
    .onConflictDoUpdate({ target: schema.users.email, set: { email: normalized } })
    .returning();
  knownUsers.add(row.id);
  return row;
}

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (session) {
    if (knownUsers.has(session.userId)) return session;
    // The cookie can outlive a local database reset: make sure the user still exists.
    const db = await getDb();
    const [user] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, session.userId));
    if (user) {
      knownUsers.add(user.id);
      return session;
    }
    return null;
  }
  if (authMode().open) {
    if (!openModeSession) {
      const user = await ensureUser(ownerEmail());
      openModeSession = { userId: user.id, email: user.email };
    }
    return openModeSession;
  }
  return null;
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) throw new HttpError(401, "No autenticado");
  return session;
}

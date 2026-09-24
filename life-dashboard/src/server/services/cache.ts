import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "../db";

/** Small persistent key/value cache (survives serverless cold starts). */

export async function readCache<T>(key: string): Promise<{ data: T; fetchedAt: Date } | null> {
  const db = await getDb();
  const [row] = await db.select().from(schema.cacheEntries).where(eq(schema.cacheEntries.key, key));
  return row ? { data: row.data as T, fetchedAt: row.fetchedAt } : null;
}

export async function writeCache(key: string, data: unknown) {
  const db = await getDb();
  const now = new Date();
  await db
    .insert(schema.cacheEntries)
    .values({ key, data, fetchedAt: now })
    .onConflictDoUpdate({ target: schema.cacheEntries.key, set: { data, fetchedAt: now } });
}

/** Atomically increments a counter stored in the cache table. */
export async function incrementCounter(key: string): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .insert(schema.cacheEntries)
    .values({ key, data: 1 })
    .onConflictDoUpdate({
      target: schema.cacheEntries.key,
      set: { data: sql`to_jsonb(coalesce((${schema.cacheEntries.data})::text::int, 0) + 1)`, fetchedAt: new Date() },
    })
    .returning();
  return Number(row.data);
}

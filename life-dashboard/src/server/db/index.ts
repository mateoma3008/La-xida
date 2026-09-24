import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { DATA_DIR, env } from "../env";
import { migrations } from "./migrations";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;

/**
 * DATABASE_URL set  → Postgres (Supabase recommended; use the pooler URL on Vercel).
 * DATABASE_URL unset → embedded PGlite (real Postgres in WASM) stored in .data/pglite.
 * Same SQL and same queries in both cases.
 */

type Runner = (sql: string) => Promise<unknown>;

const g = globalThis as unknown as { __ldDb?: Promise<DB> };

async function migrate(run: Runner, query: (sql: string) => Promise<{ id: number }[]>) {
  await run(`CREATE TABLE IF NOT EXISTS schema_migrations (id integer PRIMARY KEY, name text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;`);
  const applied = new Set((await query("SELECT id FROM schema_migrations")).map((r) => Number(r.id)));
  for (const m of migrations) {
    if (applied.has(m.id)) continue;
    await run(
      `BEGIN;\nSELECT pg_advisory_xact_lock(727274);\n${m.sql}\nINSERT INTO schema_migrations (id, name) VALUES (${m.id}, '${m.name}') ON CONFLICT DO NOTHING;\nCOMMIT;`,
    );
  }
}

async function connect(): Promise<DB> {
  if (env.databaseUrl) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    // prepare:false keeps it compatible with Supabase's transaction pooler (port 6543).
    const client = postgres(env.databaseUrl, { prepare: false, max: 5, idle_timeout: 20, onnotice: () => {} });
    await migrate(
      (s) => client.unsafe(s),
      (s) => client.unsafe(s) as unknown as Promise<{ id: number }[]>,
    );
    return drizzle(client, { schema });
  }

  if (env.isProd && process.env.VERCEL) {
    throw new Error("DATABASE_URL es obligatoria en Vercel (el sistema de archivos no es persistente).");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const client = await PGlite.create(path.join(DATA_DIR, "pglite"));
  await migrate(
    (s) => client.exec(s),
    async (s) => (await client.query<{ id: number }>(s)).rows,
  );
  return drizzle(client, { schema }) as unknown as DB;
}

export function getDb(): Promise<DB> {
  if (!g.__ldDb) {
    g.__ldDb = connect().catch((err) => {
      g.__ldDb = undefined;
      throw err;
    });
  }
  return g.__ldDb;
}

export { schema };

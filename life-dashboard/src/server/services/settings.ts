import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Settings } from "@/types";
import { getDb, schema } from "../db";

export const DEFAULT_SETTINGS: Settings = {
  name: "Mateo",
  timezone: "Europe/Madrid",
  baseCurrency: "EUR",
  theme: "system",
  showDemoData: true,
  gmailEnabled: true,
  aiEnabled: false,
  visibleCalendars: null,
  defaultCalendarId: null,
  defaultReminderMin: 10,
};

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("es", { timeZone: tz });
    return tz.length < 64;
  } catch {
    return false;
  }
}

export const settingsPatchSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    timezone: z.string().refine(isValidTimeZone, "Zona horaria no válida"),
    baseCurrency: z.enum(["EUR", "USD"]),
    theme: z.enum(["system", "light", "dark"]),
    showDemoData: z.boolean(),
    gmailEnabled: z.boolean(),
    aiEnabled: z.boolean(),
    visibleCalendars: z.array(z.string().max(300)).max(100).nullable(),
    defaultCalendarId: z.string().max(300).nullable(),
    defaultReminderMin: z.number().int().min(0).max(10080).nullable(),
  })
  .partial();

export async function getSettings(userId: string): Promise<Settings> {
  const db = await getDb();
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.userId, userId));
  return { ...DEFAULT_SETTINGS, ...((row?.data as Partial<Settings>) ?? {}) };
}

export async function updateSettings(userId: string, patch: z.infer<typeof settingsPatchSchema>): Promise<Settings> {
  const db = await getDb();
  const next = { ...(await getSettings(userId)), ...patch };
  await db
    .insert(schema.settings)
    .values({ userId, data: next })
    .onConflictDoUpdate({ target: schema.settings.userId, set: { data: next, updatedAt: new Date() } });
  return next;
}

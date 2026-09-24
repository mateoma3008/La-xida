import { boolean, date, doublePrecision, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/**
 * Typed mirror of the SQL in ./migrations.ts (the SQL is the source of truth
 * for the database; keep both in sync when adding columns).
 * Google Calendar events are NOT stored here: Google is the source of truth.
 */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = pgTable("tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  dueDate: date("due_date"),
  dueTime: text("due_time"),
  durationMin: integer("duration_min"),
  priority: text("priority").notNull().default("medium"),
  category: text("category").notNull().default("personal"),
  completed: boolean("completed").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  sortOrder: doublePrecision("sort_order").notNull().default(0),
  googleEventId: text("google_event_id"),
  googleCalendarId: text("google_calendar_id"),
  ...timestamps,
});

export const studySubjects = pgTable("study_subjects", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  color: text("color"),
  goal: text("goal"),
  examDate: date("exam_date"),
  targetMinutes: integer("target_minutes"),
  archived: boolean("archived").notNull().default(false),
  ...timestamps,
});

export const studySessions = pgTable("study_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  subjectId: uuid("subject_id").references(() => studySubjects.id, { onDelete: "set null" }),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  durationMin: integer("duration_min").notNull(),
  status: text("status").notNull().default("done"),
  notes: text("notes"),
  googleEventId: text("google_event_id"),
  ...timestamps,
});

export const workouts = pgTable("workouts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  title: text("title"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  durationMin: integer("duration_min").notNull(),
  distanceKm: doublePrecision("distance_km"),
  notes: text("notes"),
  status: text("status").notNull().default("done"),
  googleEventId: text("google_event_id"),
  ...timestamps,
});

export const portfolioPositions = pgTable("portfolio_positions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  ticker: text("ticker").notNull(),
  name: text("name"),
  symbol: text("symbol").notNull(),
  quantity: doublePrecision("quantity").notNull(),
  avgPrice: doublePrecision("avg_price").notNull(),
  currency: text("currency").notNull().default("EUR"),
  sortOrder: doublePrecision("sort_order").notNull().default(0),
  ...timestamps,
});

export const cacheEntries = pgTable("cache_entries", {
  key: text("key").primaryKey(),
  data: jsonb("data").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  data: jsonb("data").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const integrations = pgTable(
  "integrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    accountEmail: text("account_email"),
    scopes: text("scopes").notNull().default(""),
    accessTokenEnc: text("access_token_enc"),
    refreshTokenEnc: text("refresh_token_enc"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    status: text("status").notNull().default("connected"),
    config: jsonb("config").notNull().default({}),
    ...timestamps,
  },
  (t) => [uniqueIndex("integrations_user_provider").on(t.userId, t.provider)],
);

export type TaskRow = typeof tasks.$inferSelect;
export type SubjectRow = typeof studySubjects.$inferSelect;
export type StudySessionRow = typeof studySessions.$inferSelect;
export type WorkoutRow = typeof workouts.$inferSelect;
export type PositionRow = typeof portfolioPositions.$inferSelect;
export type IntegrationRow = typeof integrations.$inferSelect;

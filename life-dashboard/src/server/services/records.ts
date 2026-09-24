import "server-only";
import { and, asc, desc, eq, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { CATEGORIES, PRIORITIES, WORKOUT_TYPES, type Position, type StudySession, type Subject, type Task, type Workout } from "@/types";
import { getDb, schema } from "../db";
import type { PositionRow, StudySessionRow, SubjectRow, TaskRow, WorkoutRow } from "../db/schema";
import { HttpError, zDate, zIso, zTime } from "../http";

/* ── mappers (DB row → API shape) ──────────────────────────────────────── */

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export const toTask = (r: TaskRow): Task => ({
  id: r.id,
  title: r.title,
  description: r.description,
  dueDate: r.dueDate,
  dueTime: r.dueTime,
  durationMin: r.durationMin,
  priority: r.priority as Task["priority"],
  category: r.category as Task["category"],
  completed: r.completed,
  completedAt: iso(r.completedAt),
  sortOrder: r.sortOrder,
  googleEventId: r.googleEventId,
  googleCalendarId: r.googleCalendarId,
  createdAt: r.createdAt.toISOString(),
});

export const toSession = (r: StudySessionRow): StudySession => ({
  id: r.id,
  subjectId: r.subjectId,
  startedAt: r.startedAt.toISOString(),
  durationMin: r.durationMin,
  status: r.status as StudySession["status"],
  notes: r.notes,
  googleEventId: r.googleEventId,
});

export const toWorkout = (r: WorkoutRow): Workout => ({
  id: r.id,
  type: r.type as Workout["type"],
  title: r.title,
  startedAt: r.startedAt.toISOString(),
  durationMin: r.durationMin,
  distanceKm: r.distanceKm,
  notes: r.notes,
  status: r.status as Workout["status"],
  googleEventId: r.googleEventId,
});

export const toPosition = (r: PositionRow): Position => ({
  id: r.id,
  ticker: r.ticker,
  name: r.name,
  symbol: r.symbol,
  quantity: r.quantity,
  avgPrice: r.avgPrice,
  currency: r.currency,
});

/* ── tasks ─────────────────────────────────────────────────────────────── */

export const taskSchema = z.object({
  title: z.string().trim().min(1, "El título es obligatorio").max(200),
  description: z.string().max(5000).nullable().optional(),
  dueDate: zDate.nullable().optional(),
  dueTime: zTime.nullable().optional(),
  durationMin: z.number().int().min(1).max(24 * 60).nullable().optional(),
  priority: z.enum(PRIORITIES).optional(),
  category: z.enum(CATEGORIES).optional(),
  completed: z.boolean().optional(),
});

export async function listTasks(userId: string): Promise<Task[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.tasks)
    .where(eq(schema.tasks.userId, userId))
    .orderBy(asc(schema.tasks.completed), asc(schema.tasks.sortOrder), asc(schema.tasks.createdAt));
  return rows.map(toTask);
}

export async function createTask(userId: string, input: z.infer<typeof taskSchema>): Promise<Task> {
  const db = await getDb();
  const [{ min }] = await db
    .select({ min: sql<number>`coalesce(min(${schema.tasks.sortOrder}), 0)` })
    .from(schema.tasks)
    .where(eq(schema.tasks.userId, userId));
  const [row] = await db
    .insert(schema.tasks)
    .values({ ...input, userId, sortOrder: Number(min) - 1, completedAt: input.completed ? new Date() : null })
    .returning();
  return toTask(row);
}

export async function updateTask(userId: string, id: string, patch: Partial<z.infer<typeof taskSchema>> & { googleEventId?: string | null; googleCalendarId?: string | null }) {
  const db = await getDb();
  const extra: Partial<TaskRow> = {};
  if (patch.completed !== undefined) extra.completedAt = patch.completed ? new Date() : null;
  const [row] = await db
    .update(schema.tasks)
    .set({ ...patch, ...extra, updatedAt: new Date() })
    .where(and(eq(schema.tasks.id, id), eq(schema.tasks.userId, userId)))
    .returning();
  if (!row) throw new HttpError(404, "Tarea no encontrada");
  return toTask(row);
}

export async function getTask(userId: string, id: string) {
  const db = await getDb();
  const [row] = await db.select().from(schema.tasks).where(and(eq(schema.tasks.id, id), eq(schema.tasks.userId, userId)));
  if (!row) throw new HttpError(404, "Tarea no encontrada");
  return toTask(row);
}

export async function deleteTask(userId: string, id: string) {
  const db = await getDb();
  await db.delete(schema.tasks).where(and(eq(schema.tasks.id, id), eq(schema.tasks.userId, userId)));
}

export async function reorderTasks(userId: string, ids: string[]) {
  const db = await getDb();
  await db.transaction(async (tx) => {
    for (const [index, id] of ids.entries()) {
      await tx
        .update(schema.tasks)
        .set({ sortOrder: index })
        .where(and(eq(schema.tasks.id, id), eq(schema.tasks.userId, userId)));
    }
  });
}

/* ── study ─────────────────────────────────────────────────────────────── */

export const subjectSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(80),
  color: z.string().max(20).nullable().optional(),
  goal: z.string().max(300).nullable().optional(),
  examDate: zDate.nullable().optional(),
  targetMinutes: z.number().int().min(0).max(100_000).nullable().optional(),
  archived: z.boolean().optional(),
});

export const sessionSchema = z.object({
  subjectId: z.string().uuid().nullable().optional(),
  startedAt: zIso,
  durationMin: z.number().int().min(1).max(24 * 60),
  status: z.enum(["done", "planned"]).optional(),
  notes: z.string().max(2000).nullable().optional(),
  googleEventId: z.string().max(300).nullable().optional(),
});

export async function listSubjects(userId: string): Promise<Subject[]> {
  const db = await getDb();
  const rows = await db
    .select({
      subject: schema.studySubjects,
      doneMinutes: sql<number>`coalesce((select sum(s.duration_min) from study_sessions s where s.subject_id = ${schema.studySubjects.id} and s.status = 'done'), 0)`,
    })
    .from(schema.studySubjects)
    .where(eq(schema.studySubjects.userId, userId))
    .orderBy(asc(schema.studySubjects.archived), asc(schema.studySubjects.examDate), asc(schema.studySubjects.name));
  return rows.map(({ subject: r, doneMinutes }: { subject: SubjectRow; doneMinutes: number }) => ({
    id: r.id,
    name: r.name,
    color: r.color,
    goal: r.goal,
    examDate: r.examDate,
    targetMinutes: r.targetMinutes,
    archived: r.archived,
    doneMinutes: Number(doneMinutes),
  }));
}

export async function createSubject(userId: string, input: z.infer<typeof subjectSchema>) {
  const db = await getDb();
  const [row] = await db.insert(schema.studySubjects).values({ ...input, userId }).returning();
  return row.id;
}

export async function updateSubject(userId: string, id: string, input: Partial<z.infer<typeof subjectSchema>>) {
  const db = await getDb();
  const [row] = await db
    .update(schema.studySubjects)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(schema.studySubjects.id, id), eq(schema.studySubjects.userId, userId)))
    .returning();
  if (!row) throw new HttpError(404, "Materia no encontrada");
}

export async function deleteSubject(userId: string, id: string) {
  const db = await getDb();
  await db.delete(schema.studySubjects).where(and(eq(schema.studySubjects.id, id), eq(schema.studySubjects.userId, userId)));
}

export async function listSessions(userId: string, from?: string, to?: string): Promise<StudySession[]> {
  const db = await getDb();
  const conds = [eq(schema.studySessions.userId, userId)];
  if (from) conds.push(gte(schema.studySessions.startedAt, new Date(from)));
  if (to) conds.push(lt(schema.studySessions.startedAt, new Date(to)));
  const rows = await db
    .select()
    .from(schema.studySessions)
    .where(and(...conds))
    .orderBy(desc(schema.studySessions.startedAt))
    .limit(500);
  return rows.map(toSession);
}

async function assertSubject(userId: string, subjectId?: string | null) {
  if (!subjectId) return;
  const db = await getDb();
  const [row] = await db
    .select({ id: schema.studySubjects.id })
    .from(schema.studySubjects)
    .where(and(eq(schema.studySubjects.id, subjectId), eq(schema.studySubjects.userId, userId)));
  if (!row) throw new HttpError(400, "Materia no válida");
}

export async function createSession(userId: string, input: z.infer<typeof sessionSchema>) {
  await assertSubject(userId, input.subjectId);
  const db = await getDb();
  const [row] = await db
    .insert(schema.studySessions)
    .values({ ...input, userId, startedAt: new Date(input.startedAt) })
    .returning();
  return toSession(row);
}

export async function updateSession(userId: string, id: string, input: Partial<z.infer<typeof sessionSchema>>) {
  await assertSubject(userId, input.subjectId);
  const db = await getDb();
  const [row] = await db
    .update(schema.studySessions)
    .set({ ...input, startedAt: input.startedAt ? new Date(input.startedAt) : undefined, updatedAt: new Date() })
    .where(and(eq(schema.studySessions.id, id), eq(schema.studySessions.userId, userId)))
    .returning();
  if (!row) throw new HttpError(404, "Sesión no encontrada");
  return toSession(row);
}

export async function deleteSession(userId: string, id: string) {
  const db = await getDb();
  await db.delete(schema.studySessions).where(and(eq(schema.studySessions.id, id), eq(schema.studySessions.userId, userId)));
}

/* ── workouts ──────────────────────────────────────────────────────────── */

export const workoutSchema = z.object({
  type: z.enum(WORKOUT_TYPES),
  title: z.string().trim().max(120).nullable().optional(),
  startedAt: zIso,
  durationMin: z.number().int().min(1).max(24 * 60),
  distanceKm: z.number().min(0).max(1000).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  status: z.enum(["done", "planned"]).optional(),
  googleEventId: z.string().max(300).nullable().optional(),
});

export async function listWorkouts(userId: string, from?: string, to?: string): Promise<Workout[]> {
  const db = await getDb();
  const conds = [eq(schema.workouts.userId, userId)];
  if (from) conds.push(gte(schema.workouts.startedAt, new Date(from)));
  if (to) conds.push(lt(schema.workouts.startedAt, new Date(to)));
  const rows = await db
    .select()
    .from(schema.workouts)
    .where(and(...conds))
    .orderBy(desc(schema.workouts.startedAt))
    .limit(500);
  return rows.map(toWorkout);
}

export async function createWorkout(userId: string, input: z.infer<typeof workoutSchema>) {
  const db = await getDb();
  const [row] = await db
    .insert(schema.workouts)
    .values({ ...input, userId, startedAt: new Date(input.startedAt) })
    .returning();
  return toWorkout(row);
}

export async function updateWorkout(userId: string, id: string, input: Partial<z.infer<typeof workoutSchema>>) {
  const db = await getDb();
  const [row] = await db
    .update(schema.workouts)
    .set({ ...input, startedAt: input.startedAt ? new Date(input.startedAt) : undefined, updatedAt: new Date() })
    .where(and(eq(schema.workouts.id, id), eq(schema.workouts.userId, userId)))
    .returning();
  if (!row) throw new HttpError(404, "Entrenamiento no encontrado");
  return toWorkout(row);
}

export async function deleteWorkout(userId: string, id: string) {
  const db = await getDb();
  await db.delete(schema.workouts).where(and(eq(schema.workouts.id, id), eq(schema.workouts.userId, userId)));
}

/* ── portfolio positions ───────────────────────────────────────────────── */

export const positionSchema = z.object({
  ticker: z.string().trim().min(1).max(20).transform((s) => s.toUpperCase()),
  name: z.string().trim().max(80).nullable().optional(),
  symbol: z.string().trim().min(1).max(30).transform((s) => s.toUpperCase()),
  quantity: z.number().min(0).max(1e9),
  avgPrice: z.number().min(0).max(1e9),
  currency: z.string().trim().length(3).transform((s) => s.toUpperCase()),
});

export async function listPositions(userId: string): Promise<Position[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.portfolioPositions)
    .where(eq(schema.portfolioPositions.userId, userId))
    .orderBy(asc(schema.portfolioPositions.sortOrder), asc(schema.portfolioPositions.createdAt));
  return rows.map(toPosition);
}

export async function createPosition(userId: string, input: z.infer<typeof positionSchema>) {
  const db = await getDb();
  const [row] = await db.insert(schema.portfolioPositions).values({ ...input, userId }).returning();
  return toPosition(row);
}

export async function updatePosition(userId: string, id: string, input: Partial<z.infer<typeof positionSchema>>) {
  const db = await getDb();
  const [row] = await db
    .update(schema.portfolioPositions)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(schema.portfolioPositions.id, id), eq(schema.portfolioPositions.userId, userId)))
    .returning();
  if (!row) throw new HttpError(404, "Posición no encontrada");
  return toPosition(row);
}

export async function deletePosition(userId: string, id: string) {
  const db = await getDb();
  await db.delete(schema.portfolioPositions).where(and(eq(schema.portfolioPositions.id, id), eq(schema.portfolioPositions.userId, userId)));
}

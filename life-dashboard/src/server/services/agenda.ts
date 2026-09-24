import "server-only";
import { and, eq, gte, lte } from "drizzle-orm";
import { kindForCategory } from "@/lib/categorize";
import { addDaysToDate, civilDate, zonedToIso } from "@/lib/time";
import { WORKOUT_LABEL, type AgendaItem, type AgendaResponse, type Subject } from "@/types";
import { getDb, schema } from "../db";
import { getGoogleIntegration } from "../google/client";
import { listEvents } from "../google/calendar";
import { hasFeature } from "../google/oauth";
import { HttpError } from "../http";
import { listSessions, listSubjects, listWorkouts, toTask } from "./records";
import { getSettings, isValidTimeZone } from "./settings";

/**
 * One chronological feed for a time range: Google Calendar events (source of
 * truth for events) + dated tasks + study sessions + workouts from the DB.
 */
export async function getAgenda(userId: string, from: string, to: string, tzOverride?: string | null): Promise<AgendaResponse> {
  if (new Date(to).getTime() - new Date(from).getTime() > 62 * 86_400_000) throw new HttpError(400, "Rango demasiado grande");
  const settings = await getSettings(userId);
  const tz = tzOverride && isValidTimeZone(tzOverride) ? tzOverride : settings.timezone;

  const integration = await getGoogleIntegration(userId);
  const calendarConnected = Boolean(integration && hasFeature(integration.scopes, "calendar"));
  let events: AgendaItem[] = [];
  let calendarError: string | undefined;
  if (calendarConnected) {
    try {
      events = await listEvents(userId, from, to, tz);
    } catch (err) {
      calendarError = err instanceof Error ? err.message : "No se pudo leer Google Calendar";
    }
  }
  const demo = !calendarConnected && settings.showDemoData;
  if (demo) events = demoEvents(from, to, tz);

  const fromDate = civilDate(new Date(from), tz);
  const toDate = civilDate(new Date(new Date(to).getTime() - 1), tz);

  const db = await getDb();
  const [taskRows, sessions, workouts, subjects] = await Promise.all([
    db
      .select()
      .from(schema.tasks)
      .where(and(eq(schema.tasks.userId, userId), gte(schema.tasks.dueDate, fromDate), lte(schema.tasks.dueDate, toDate))),
    listSessions(userId, from, to),
    listWorkouts(userId, from, to),
    listSubjects(userId),
  ]);
  const subjectById = new Map<string, Subject>(subjects.map((s) => [s.id, s]));

  // Local records linked to a Google event replace that event in the feed.
  const linked = new Set<string>([...sessions, ...workouts].map((r) => r.googleEventId).filter(Boolean) as string[]);
  const taskByEvent = new Map(taskRows.filter((t) => t.googleEventId).map((t) => [t.googleEventId!, t]));

  const items: AgendaItem[] = events
    .filter((e) => !linked.has(e.refId))
    .map((e) => {
      const task = taskByEvent.get(e.refId);
      return task ? { ...e, status: task.completed ? ("done" as const) : e.status } : e;
    });
  const eventIds = new Set(events.map((e) => e.refId));

  for (const row of taskRows) {
    if (row.googleEventId && eventIds.has(row.googleEventId)) continue;
    const t = toTask(row);
    const start = zonedToIso(t.dueDate!, t.dueTime, tz);
    items.push({
      id: `t:${t.id}`,
      source: "task",
      kind: "task",
      category: t.category,
      title: t.title,
      start,
      end: t.dueTime && t.durationMin ? new Date(new Date(start).getTime() + t.durationMin * 60000).toISOString() : null,
      allDay: !t.dueTime,
      status: t.completed ? "done" : "pending",
      description: t.description,
      refId: t.id,
    });
  }

  for (const s of sessions) {
    const subject = s.subjectId ? subjectById.get(s.subjectId) : undefined;
    items.push({
      id: `s:${s.id}`,
      source: "study",
      kind: "study",
      category: "study",
      title: subject ? `Estudiar ${subject.name}` : "Sesión de estudio",
      start: s.startedAt,
      end: new Date(new Date(s.startedAt).getTime() + s.durationMin * 60000).toISOString(),
      allDay: false,
      status: s.status === "done" ? "done" : "planned",
      description: s.notes,
      color: subject?.color ?? null,
      refId: s.id,
    });
  }

  for (const w of workouts) {
    items.push({
      id: `w:${w.id}`,
      source: "workout",
      kind: "workout",
      category: "fitness",
      title: w.title ? `${WORKOUT_LABEL[w.type]} · ${w.title}` : WORKOUT_LABEL[w.type],
      start: w.startedAt,
      end: new Date(new Date(w.startedAt).getTime() + w.durationMin * 60000).toISOString(),
      allDay: false,
      status: w.status === "done" ? "done" : "planned",
      description: w.notes,
      refId: w.id,
    });
  }

  items.sort((a, b) => a.start.localeCompare(b.start) || Number(b.allDay) - Number(a.allDay));
  return { items, calendar: { connected: calendarConnected, demo, error: calendarError } };
}

/* ── clearly-marked example data, only while Google Calendar isn't connected ── */

const DEMO_WEEK: Record<number, [string, string, string, "study" | "fitness" | "personal" | "other"][]> = {
  1: [["08:30", "14:30", "Clases", "study"], ["17:00", "18:30", "Estudiar matemáticas", "study"], ["19:00", "20:30", "Entrenamiento fútbol", "fitness"]],
  2: [["08:30", "14:30", "Clases", "study"], ["17:30", "18:30", "Inglés", "study"], ["19:00", "20:00", "Gym · pecho y hombro", "fitness"]],
  3: [["08:30", "14:30", "Clases", "study"], ["16:30", "18:00", "Estudiar física", "study"], ["19:00", "20:30", "Entrenamiento fútbol", "fitness"]],
  4: [["08:30", "14:30", "Clases", "study"], ["17:00", "17:45", "Cita dentista", "personal"], ["18:30", "19:30", "Correr 5 km", "fitness"]],
  5: [["08:30", "14:30", "Clases", "study"], ["19:30", "21:00", "Entrenamiento fútbol", "fitness"]],
  6: [["11:00", "12:30", "Partido de fútbol", "fitness"], ["18:00", "20:00", "Editar vídeo de YouTube", "other"]],
  0: [["10:30", "12:00", "Repasar para el examen", "study"]],
};

function demoEvents(from: string, to: string, tz: string): AgendaItem[] {
  const items: AgendaItem[] = [];
  let date = civilDate(new Date(from), tz);
  const last = civilDate(new Date(new Date(to).getTime() - 1), tz);
  for (let i = 0; i < 62 && date <= last; i++, date = addDaysToDate(date, 1)) {
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    DEMO_WEEK[weekday].forEach(([start, end, title, category], n) => {
      items.push({
        id: `demo:${date}:${n}`,
        source: "demo",
        kind: title.startsWith("Cita") ? "appointment" : title === "Clases" ? "event" : kindForCategory(category),
        category,
        title,
        start: zonedToIso(date, start, tz),
        end: zonedToIso(date, end, tz),
        allDay: false,
        status: "confirmed",
        refId: `demo-${date}-${n}`,
        demo: true,
      });
    });
  }
  return items;
}

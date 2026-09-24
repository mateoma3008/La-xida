import "server-only";
import { categorize, kindForCategory } from "@/lib/categorize";
import { zonedToIso } from "@/lib/time";
import { CATEGORIES, type AgendaItem, type CalendarInfo, type Category, type EventInput } from "@/types";
import { getSettings } from "../services/settings";
import { cached, clearUserCaches, googleFetch } from "./client";

const BASE = "https://www.googleapis.com/calendar/v3";
const enc = encodeURIComponent;

type GEventTime = { date?: string; dateTime?: string; timeZone?: string };
type GEvent = {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start: GEventTime;
  end: GEventTime;
  extendedProperties?: { private?: Record<string, string> };
};

type GCalendar = {
  id: string;
  summary: string;
  summaryOverride?: string;
  primary?: boolean;
  backgroundColor?: string;
  accessRole: string;
  selected?: boolean;
  timeZone?: string;
};

export async function listCalendars(userId: string): Promise<CalendarInfo[]> {
  const settings = await getSettings(userId);
  const data = await cached(`${userId}|cal|list`, 5 * 60_000, () =>
    googleFetch<{ items?: GCalendar[] }>(
      userId,
      "calendar",
      `${BASE}/users/me/calendarList?maxResults=250&fields=items(id,summary,summaryOverride,primary,backgroundColor,accessRole,selected,timeZone)`,
    ),
  );
  return (data.items ?? [])
    .map((c) => ({
      id: c.id,
      summary: c.summaryOverride ?? c.summary,
      primary: Boolean(c.primary),
      color: c.backgroundColor ?? null,
      accessRole: c.accessRole,
      timeZone: c.timeZone,
      visible: settings.visibleCalendars ? settings.visibleCalendars.includes(c.id) : Boolean(c.selected ?? c.primary),
    }))
    .sort((a, b) => Number(b.primary) - Number(a.primary) || a.summary.localeCompare(b.summary));
}

function toAgendaItem(e: GEvent, cal: CalendarInfo, tz: string): AgendaItem {
  const allDay = Boolean(e.start.date);
  const stored = e.extendedProperties?.private?.ldCategory as Category | undefined;
  const guess = categorize(`${e.summary ?? ""} ${e.location ?? ""}`);
  const category = stored && CATEGORIES.includes(stored) ? stored : guess.category;
  return {
    id: `g:${cal.id}:${e.id}`,
    source: "google",
    kind: stored ? kindForCategory(category, guess.kind) : guess.kind,
    category,
    title: e.summary?.trim() || "(Sin título)",
    start: allDay ? zonedToIso(e.start.date!, null, tz) : new Date(e.start.dateTime!).toISOString(),
    end: allDay ? zonedToIso(e.end.date!, null, tz) : new Date(e.end.dateTime!).toISOString(),
    allDay,
    status: e.status === "tentative" ? "tentative" : "confirmed",
    description: e.description ?? null,
    location: e.location ?? null,
    calendarId: cal.id,
    calendarName: cal.summary,
    color: cal.color,
    htmlLink: e.htmlLink ?? null,
    refId: e.id,
  };
}

async function fetchCalendarEvents(userId: string, cal: CalendarInfo, timeMin: string, timeMax: string, tz: string) {
  const items: GEvent[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      timeMin,
      timeMax,
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "250",
      fields: "nextPageToken,items(id,status,summary,description,location,htmlLink,start,end,extendedProperties)",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const data = await googleFetch<{ items?: GEvent[]; nextPageToken?: string }>(
      userId,
      "calendar",
      `${BASE}/calendars/${enc(cal.id)}/events?${params}`,
    );
    items.push(...(data.items ?? []));
    pageToken = data.nextPageToken;
  } while (pageToken && items.length < 1000);
  return items.filter((e) => e.status !== "cancelled" && (e.start.date || e.start.dateTime)).map((e) => toAgendaItem(e, cal, tz));
}

export async function listEvents(userId: string, timeMin: string, timeMax: string, tz: string): Promise<AgendaItem[]> {
  const calendars = (await listCalendars(userId)).filter((c) => c.visible);
  const key = `${userId}|cal|ev|${calendars.map((c) => c.id).join(",")}|${timeMin}|${timeMax}|${tz}`;
  return cached(key, 60_000, async () => {
    const results = await Promise.allSettled(calendars.map((c) => fetchCalendarEvents(userId, c, timeMin, timeMax, tz)));
    const ok = results.filter((r): r is PromiseFulfilledResult<AgendaItem[]> => r.status === "fulfilled");
    if (!ok.length && results.length) throw (results[0] as PromiseRejectedResult).reason;
    return ok.flatMap((r) => r.value).sort((a, b) => a.start.localeCompare(b.start));
  });
}

function eventBody(input: EventInput, tz: string) {
  const timeZone = input.timeZone ?? tz;
  const when = (v: string) => (input.allDay ? { date: v.slice(0, 10) } : { dateTime: new Date(v).toISOString(), timeZone });
  return {
    summary: input.title,
    description: input.description || undefined,
    location: input.location || undefined,
    start: when(input.start),
    end: when(input.end),
    reminders:
      input.reminderMin === undefined || input.reminderMin === null
        ? { useDefault: true }
        : { useDefault: false, overrides: [{ method: "popup", minutes: input.reminderMin }] },
    extendedProperties: { private: { ldCategory: input.category ?? "other", ldSource: "life-dashboard" } },
  };
}

export async function createEvent(userId: string, input: EventInput) {
  const settings = await getSettings(userId);
  const calendarId = input.calendarId || settings.defaultCalendarId || "primary";
  const ev = await googleFetch<GEvent>(userId, "calendar", `${BASE}/calendars/${enc(calendarId)}/events`, {
    method: "POST",
    body: JSON.stringify(eventBody(input, settings.timezone)),
  });
  clearUserCaches(userId, "cal|ev");
  return { id: ev.id, calendarId, htmlLink: ev.htmlLink ?? null };
}

export async function updateEvent(userId: string, calendarId: string, eventId: string, input: EventInput) {
  const settings = await getSettings(userId);
  const ev = await googleFetch<GEvent>(userId, "calendar", `${BASE}/calendars/${enc(calendarId)}/events/${enc(eventId)}`, {
    method: "PATCH",
    body: JSON.stringify(eventBody(input, settings.timezone)),
  });
  clearUserCaches(userId, "cal|ev");
  return { id: ev.id, calendarId, htmlLink: ev.htmlLink ?? null };
}

export async function deleteEvent(userId: string, calendarId: string, eventId: string) {
  await googleFetch<void>(userId, "calendar", `${BASE}/calendars/${enc(calendarId)}/events/${enc(eventId)}`, { method: "DELETE" });
  clearUserCaches(userId, "cal|ev");
}

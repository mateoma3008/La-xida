"use client";

import useSWR, { mutate } from "swr";
import { fetcher } from "@/lib/api";
import type {
  AgendaResponse,
  CalendarInfo,
  FitnessSummary,
  ImportantEmail,
  IntegrationsStatus,
  PortfolioResponse,
  Settings,
  StudySession,
  Subject,
  Task,
  Workout,
} from "@/types";

export type Me = { email: string; settings: Settings; integrations: IntegrationsStatus };

export const useMe = () => useSWR<Me>("/api/me", fetcher);

const range = (from: Date, to: Date) => `from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`;

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const useAgenda = (from: Date, to: Date) =>
  useSWR<AgendaResponse>(`/api/agenda?${range(from, to)}&tz=${encodeURIComponent(browserTimeZone())}`, fetcher, { keepPreviousData: true });

export const useTasks = () => useSWR<{ tasks: Task[] }>("/api/tasks", fetcher);
export const useSubjects = () => useSWR<{ subjects: Subject[] }>("/api/study/subjects", fetcher);
export const useSessions = (from: Date, to: Date) => useSWR<{ sessions: StudySession[] }>(`/api/study/sessions?${range(from, to)}`, fetcher);
export const useWorkouts = (from: Date, to: Date) => useSWR<{ workouts: Workout[] }>(`/api/workouts?${range(from, to)}`, fetcher);
export const usePortfolio = () => useSWR<PortfolioResponse>("/api/portfolio", fetcher, { revalidateOnFocus: false });
export const useImportant = (enabled: boolean) =>
  useSWR<{ status: string; emails: ImportantEmail[] }>(enabled ? "/api/gmail/important" : null, fetcher, { revalidateOnFocus: false });
export const useFitness = () => useSWR<FitnessSummary>("/api/fitness", fetcher, { revalidateOnFocus: false });
export const useCalendars = (enabled: boolean) => useSWR<{ calendars: CalendarInfo[] }>(enabled ? "/api/calendar/calendars" : null, fetcher);

/** Revalidate every cached key that starts with one of the prefixes. */
export function revalidate(...prefixes: string[]) {
  return mutate((key) => typeof key === "string" && prefixes.some((p) => key.startsWith(p)));
}

/* ── date ranges (browser local time, weeks start on Monday) ───────────── */

export function dayRange(d: Date): [Date, Date] {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return [start, new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1)];
}

export function weekRange(d: Date): [Date, Date] {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return [start, new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7)];
}

export function monthRange(d: Date): [Date, Date] {
  return [new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 1)];
}

export function addDays(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
}

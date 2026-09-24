import "server-only";
import { addDaysToDate, civilDate } from "@/lib/time";
import type { FitnessDay, FitnessSummary } from "@/types";
import { HttpError } from "../http";
import { cached, GoogleApiError, googleFetch } from "./client";

/**
 * Google Health API v4 (https://health.googleapis.com/v4) — the official
 * successor of the Fitbit Web API (legacy endpoints were retired in Sept 2026).
 * Read-only. Only aggregated numbers are requested; nothing is persisted.
 */

const HB = "https://health.googleapis.com/v4/users/me/dataTypes";

type CivilDate = { year: number; month: number; day: number };
const toCivil = (d: string): CivilDate => {
  const [year, month, day] = d.split("-").map(Number);
  return { year, month, day };
};
const fromCivil = (c?: { date?: CivilDate }) =>
  c?.date ? `${c.date.year}-${String(c.date.month).padStart(2, "0")}-${String(c.date.day).padStart(2, "0")}` : "";

type RollupPoint = {
  civilStartTime?: { date?: CivilDate };
  steps?: { countSum?: string };
  distance?: { millimetersSum?: string };
  totalCalories?: { kcalSum?: number };
  activeZoneMinutes?: { sumInPeakHeartZone?: string; sumInCardioHeartZone?: string; sumInFatBurnHeartZone?: string };
};

async function dailyRollUp(userId: string, dataType: string, start: string, endExclusive: string): Promise<RollupPoint[]> {
  const data = await googleFetch<{ rollupDataPoints?: RollupPoint[] }>(userId, "health", `${HB}/${dataType}/dataPoints:dailyRollUp`, {
    method: "POST",
    body: JSON.stringify({ range: { start: { date: toCivil(start) }, end: { date: toCivil(endExclusive) } }, windowSizeDays: 1 }),
  });
  return data.rollupDataPoints ?? [];
}

async function listPoints<T>(userId: string, dataType: string, filter: string, pageSize = 25): Promise<T[]> {
  const params = new URLSearchParams({ filter, pageSize: String(pageSize) });
  const data = await googleFetch<{ dataPoints?: T[] }>(userId, "health", `${HB}/${dataType}/dataPoints?${params}`);
  return data.dataPoints ?? [];
}

type SleepPoint = {
  sleep?: {
    interval?: { startTime?: string; endTime?: string; civilEndTime?: { date?: CivilDate } };
    summary?: { minutesAsleep?: string };
    metadata?: { mainSleep?: boolean };
  };
};
type ExercisePoint = {
  name?: string;
  exercise?: {
    displayName?: string;
    interval?: { startTime?: string; endTime?: string };
    activeDuration?: string;
    metricsSummary?: { caloriesKcal?: number; distanceMillimeters?: number };
  };
};
type RestingHrPoint = { dailyRestingHeartRate?: { beatsPerMinute?: string; date?: CivilDate } };

const num = (v: unknown) => (v === undefined || v === null || v === "" ? null : Number(v));

export async function fitnessSummary(userId: string, tz: string): Promise<FitnessSummary> {
  return cached(`${userId}|health|summary`, 15 * 60_000, async () => {
    const today = civilDate(new Date(), tz);
    const start = addDaysToDate(today, -6);
    const end = addDaysToDate(today, 1);
    const unavailable: string[] = [];
    const settle = async <T>(label: string, p: Promise<T>): Promise<T | null> => {
      try {
        return await p;
      } catch (err) {
        if (err instanceof HttpError) throw err; // not connected / reauth → handled by caller
        unavailable.push(label);
        if (err instanceof GoogleApiError) console.warn(`[health] ${label}: ${err.status} ${err.message}`);
        return null;
      }
    };

    const [steps, distance, calories, azm, sleep, exercise, resting] = await Promise.all([
      settle("pasos", dailyRollUp(userId, "steps", start, end)),
      settle("distancia", dailyRollUp(userId, "distance", start, end)),
      settle("calorías", dailyRollUp(userId, "total-calories", start, end)),
      settle("minutos en zona activa", dailyRollUp(userId, "active-zone-minutes", start, end)),
      settle("sueño", listPoints<SleepPoint>(userId, "sleep", `sleep.interval.civil_end_time >= "${addDaysToDate(today, -1)}"`, 5)),
      settle("entrenamientos", listPoints<ExercisePoint>(userId, "exercise", `exercise.interval.civil_start_time >= "${start}"`, 20)),
      settle(
        "frecuencia cardíaca en reposo",
        listPoints<RestingHrPoint>(userId, "daily-resting-heart-rate", `daily_resting_heart_rate.date >= "${addDaysToDate(today, -2)}"`, 3),
      ),
    ]);

    const days = new Map<string, FitnessDay>();
    for (let d = start; d < end; d = addDaysToDate(d, 1)) {
      days.set(d, { date: d, steps: null, distanceKm: null, caloriesKcal: null, activeZoneMinutes: null });
    }
    const each = (points: RollupPoint[] | null, apply: (day: FitnessDay, p: RollupPoint) => void) =>
      points?.forEach((p) => {
        const day = days.get(fromCivil(p.civilStartTime));
        if (day) apply(day, p);
      });
    each(steps, (d, p) => (d.steps = num(p.steps?.countSum)));
    each(distance, (d, p) => {
      const mm = num(p.distance?.millimetersSum);
      d.distanceKm = mm === null ? null : Math.round(mm / 10_000) / 100;
    });
    each(calories, (d, p) => (d.caloriesKcal = p.totalCalories?.kcalSum != null ? Math.round(p.totalCalories.kcalSum) : null));
    each(azm, (d, p) => {
      const z = p.activeZoneMinutes;
      d.activeZoneMinutes = z ? (num(z.sumInPeakHeartZone) ?? 0) + (num(z.sumInCardioHeartZone) ?? 0) + (num(z.sumInFatBurnHeartZone) ?? 0) : null;
    });

    const mainSleep = (sleep ?? []).map((p) => p.sleep).find((s) => s?.interval?.endTime && (s.metadata?.mainSleep ?? true));
    const week = Array.from(days.values());
    return {
      connected: true,
      status: unavailable.length === 7 ? "missing_scope" : "connected",
      today: days.get(today) ?? null,
      week,
      restingHeartRate: num(resting?.[0]?.dailyRestingHeartRate?.beatsPerMinute),
      sleep: mainSleep
        ? {
            date: fromCivil(mainSleep.interval?.civilEndTime) || today,
            minutesAsleep: Number(mainSleep.summary?.minutesAsleep ?? 0),
            start: mainSleep.interval!.startTime!,
            end: mainSleep.interval!.endTime!,
          }
        : null,
      exercises: (exercise ?? []).slice(0, 10).map((p, i) => {
        const e = p.exercise!;
        const startIso = e.interval?.startTime ?? new Date().toISOString();
        const durationSec = e.activeDuration
          ? parseFloat(e.activeDuration)
          : (new Date(e.interval?.endTime ?? startIso).getTime() - new Date(startIso).getTime()) / 1000;
        const mm = e.metricsSummary?.distanceMillimeters;
        return {
          id: p.name ?? `ex-${i}`,
          name: e.displayName ?? "Ejercicio",
          start: startIso,
          durationMin: Math.round(durationSec / 60),
          caloriesKcal: e.metricsSummary?.caloriesKcal != null ? Math.round(e.metricsSummary.caloriesKcal) : null,
          distanceKm: mm ? Math.round(mm / 10_000) / 100 : null,
        };
      }),
      unavailable,
      fetchedAt: new Date().toISOString(),
    };
  });
}

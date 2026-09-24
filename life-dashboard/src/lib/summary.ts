import type { AgendaItem, Subject, Task } from "@/types";
import { fmtTime, plural } from "./format";
import { toDateKey } from "./time";

/**
 * Rule-based "Resumen de hoy". No AI, no network: just counts and one
 * useful sentence about how the day looks. No life advice.
 */

export type DaySummary = {
  headline: string;
  sentence: string;
  counts: { events: number; pendingTasks: number; workouts: number; study: number };
  alerts: string[];
};

const isToday = (iso: string, now: Date) => toDateKey(new Date(iso)) === toDateKey(now);

function shortLabel(item: AgendaItem): string {
  const t = item.title.toLowerCase();
  if (item.kind === "study") return "estudio";
  if (item.kind === "workout") {
    const sport = t.match(/fútbol|futbol|gym|correr|pádel|padel|natación|bici|baloncesto|tenis|yoga/);
    return sport ? sport[0].replace("futbol", "fútbol") : "entreno";
  }
  if (item.kind === "appointment") return "citas";
  if (item.kind === "task") return "tareas";
  return t.split(/\s+/)[0];
}

const joinEs = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} y ${parts.at(-1)}`);

export function buildDaySummary(items: AgendaItem[], tasks: Task[], subjects: Subject[], now = new Date()): DaySummary {
  const today = items.filter((i) => isToday(i.start, now));
  const scheduled = today.filter((i) => i.source !== "task");
  const todayKey = toDateKey(now);
  const pendingTasks = tasks.filter((t) => !t.completed && t.dueDate && t.dueDate <= todayKey);
  const overdue = pendingTasks.filter((t) => t.dueDate! < todayKey);

  const counts = {
    events: scheduled.filter((i) => i.kind !== "study" && i.kind !== "workout").length,
    pendingTasks: pendingTasks.length,
    workouts: scheduled.filter((i) => i.kind === "workout").length,
    study: scheduled.filter((i) => i.kind === "study").length,
  };

  const parts: string[] = [];
  if (counts.events) parts.push(plural(counts.events, "evento", "eventos"));
  if (counts.study) parts.push(plural(counts.study, "sesión de estudio", "sesiones de estudio"));
  if (counts.workouts) parts.push(plural(counts.workouts, "entrenamiento", "entrenamientos"));
  if (counts.pendingTasks) parts.push(plural(counts.pendingTasks, "tarea pendiente", "tareas pendientes"));
  const headline = parts.length ? `Hoy tienes ${joinEs(parts)}.` : "Hoy no tienes nada programado.";

  // One useful sentence.
  const timed = scheduled.filter((i) => !i.allDay && i.status !== "done");
  const current = timed.find((i) => new Date(i.start) <= now && i.end && new Date(i.end) > now);
  const upcoming = timed.filter((i) => new Date(i.start) > now);
  let sentence = "";
  if (current) {
    sentence = `Ahora: ${current.title} hasta las ${fmtTime(current.end!)}.`;
  } else {
    const periods: [string, (h: number) => boolean][] = [
      ["mañana", (h) => h < 14],
      ["tarde", (h) => h >= 14 && h < 21],
      ["noche", (h) => h >= 21],
    ];
    for (const [name, test] of periods) {
      const inPeriod = upcoming.filter((i) => test(new Date(i.start).getHours()));
      if (inPeriod.length >= 2) {
        const labels = Array.from(new Set(inPeriod.map(shortLabel))).slice(0, 3);
        sentence = `Tu ${name} está bastante ocupada${labels.length > 1 ? ` entre ${joinEs(labels)}` : ""}.`;
        break;
      }
    }
    if (!sentence && upcoming[0]) sentence = `Lo próximo: ${upcoming[0].title} a las ${fmtTime(upcoming[0].start)}.`;
    if (!sentence) sentence = scheduled.length ? "No te queda nada más en el calendario hoy." : "Día despejado en el calendario.";
  }

  const alerts: string[] = [];
  if (overdue.length) alerts.push(`${plural(overdue.length, "tarea vencida", "tareas vencidas")} sin completar.`);
  for (const s of subjects) {
    if (!s.examDate || s.archived) continue;
    const days = Math.round((new Date(`${s.examDate}T00:00:00`).getTime() - new Date(`${todayKey}T00:00:00`).getTime()) / 86_400_000);
    if (days >= 0 && days <= 7) {
      const when = days === 0 ? "hoy" : days === 1 ? "mañana" : `en ${days} días`;
      const progress = s.targetMinutes ? ` · ${Math.round((s.doneMinutes / s.targetMinutes) * 100)} % del objetivo` : "";
      alerts.push(`Examen de ${s.name} ${when}${progress}.`);
    }
  }
  return { headline, sentence, counts, alerts };
}

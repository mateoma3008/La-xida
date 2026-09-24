import { describe, expect, it } from "vitest";
import type { AgendaItem, Task } from "@/types";
import { computeMetrics } from "../metrics";
import { buildDaySummary } from "../summary";

const NOW = new Date(2026, 8, 24, 13, 0);
const at = (h: number, m = 0) => new Date(2026, 8, 24, h, m).toISOString();
const item = (p: Partial<AgendaItem>): AgendaItem => ({
  id: Math.random().toString(),
  source: "google",
  kind: "event",
  category: "other",
  title: "X",
  start: at(10),
  end: at(11),
  allDay: false,
  status: "confirmed",
  refId: "r",
  ...p,
});
const task = (p: Partial<Task>): Task => ({
  id: Math.random().toString(),
  title: "T",
  description: null,
  dueDate: "2026-09-24",
  dueTime: null,
  durationMin: null,
  priority: "medium",
  category: "personal",
  completed: false,
  completedAt: null,
  sortOrder: 0,
  googleEventId: null,
  googleCalendarId: null,
  createdAt: at(8),
  ...p,
});

describe("buildDaySummary", () => {
  it("counts and describes a busy afternoon", () => {
    const items = [
      item({ title: "Clase", start: at(9), end: at(10) }),
      item({ title: "Estudiar mates", kind: "study", category: "study", start: at(16, 30), end: at(18) }),
      item({ title: "Entrenamiento fútbol", kind: "workout", category: "fitness", start: at(18), end: at(20) }),
    ];
    const s = buildDaySummary(items, [task({}), task({ completed: true })], [], NOW);
    expect(s.counts).toEqual({ events: 1, pendingTasks: 1, workouts: 1, study: 1 });
    expect(s.headline).toBe("Hoy tienes 1 evento, 1 sesión de estudio, 1 entrenamiento y 1 tarea pendiente.");
    expect(s.sentence).toBe("Tu tarde está bastante ocupada entre estudio y fútbol.");
  });

  it("empty day", () => {
    const s = buildDaySummary([], [], [], NOW);
    expect(s.headline).toBe("Hoy no tienes nada programado.");
    expect(s.sentence).toBe("Día despejado en el calendario.");
  });

  it("warns about overdue tasks and close exams", () => {
    const s = buildDaySummary([], [task({ dueDate: "2026-09-20" })], [
      { id: "s", name: "Matemáticas", color: null, goal: null, examDate: "2026-09-27", targetMinutes: 480, archived: false, doneMinutes: 240 },
    ], NOW);
    expect(s.alerts).toEqual(["1 tarea vencida sin completar.", "Examen de Matemáticas en 3 días · 50 % del objetivo."]);
  });
});

describe("computeMetrics", () => {
  it("merges overlapping busy time and only counts logged sessions", () => {
    const items = [
      item({ start: at(9), end: at(11) }),
      item({ start: at(10), end: at(12) }),
      item({ source: "study", kind: "study", status: "done", start: at(16), end: at(17, 30) }),
      item({ source: "study", kind: "study", status: "planned", start: at(19), end: at(20) }),
      item({ source: "workout", kind: "workout", status: "done", start: at(18), end: at(19) }),
    ];
    const m = computeMetrics(items, [task({ completed: true, completedAt: at(12) })], new Date(2026, 8, 24), new Date(2026, 8, 25));
    expect(m).toMatchObject({ tasksDone: 1, studyMin: 90, workouts: 1, events: 2, busyMin: 3 * 60 + 90 + 60 + 60 });
  });
});

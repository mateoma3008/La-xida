import type { AgendaItem, Task } from "@/types";

export type Metrics = { tasksDone: number; studyMin: number; workouts: number; workoutMin: number; events: number; busyMin: number };

/** Small, honest metrics: only logged (done) study/workouts count as done. */
export function computeMetrics(items: AgendaItem[], tasks: Task[], from: Date, to: Date): Metrics {
  const inRange = (iso: string | null) => Boolean(iso) && new Date(iso!) >= from && new Date(iso!) < to;
  const tasksDone = tasks.filter((t) => t.completed && inRange(t.completedAt)).length;
  const dur = (i: AgendaItem) => (i.end ? Math.max(0, (new Date(i.end).getTime() - new Date(i.start).getTime()) / 60000) : 0);
  const study = items.filter((i) => i.source === "study" && i.status === "done");
  const workouts = items.filter((i) => i.source === "workout" && i.status === "done");
  const events = items.filter((i) => (i.source === "google" || i.source === "demo") && !i.allDay);

  // Busy time = union of timed, non-task intervals (overlaps counted once).
  const intervals = items
    .filter((i) => i.source !== "task" && !i.allDay && i.end)
    .map((i) => [Math.max(new Date(i.start).getTime(), from.getTime()), Math.min(new Date(i.end!).getTime(), to.getTime())] as const)
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  let busy = 0;
  let curStart = -1;
  let curEnd = -1;
  for (const [a, b] of intervals) {
    if (a > curEnd) {
      if (curEnd > curStart) busy += curEnd - curStart;
      curStart = a;
      curEnd = b;
    } else curEnd = Math.max(curEnd, b);
  }
  if (curEnd > curStart) busy += curEnd - curStart;

  return {
    tasksDone,
    studyMin: Math.round(study.reduce((a, i) => a + dur(i), 0)),
    workouts: workouts.length,
    workoutMin: Math.round(workouts.reduce((a, i) => a + dur(i), 0)),
    events: events.length,
    busyMin: Math.round(busy / 60000),
  };
}

"use client";

import { ArrowUpRight, Calendar, CreditCard, Mail, Star, Ticket } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toggleTask } from "@/components/agenda";
import { useUI } from "@/components/shell/ui-context";
import { Badge, Card, Checkbox, cx, Dot, Empty, ErrorNote, Segmented, SkeletonList } from "@/components/ui";
import { dayRange, monthRange, useAgenda, useImportant, useTasks, weekRange, type Me } from "@/hooks/data";
import { relativeDayLabel } from "@/lib/format";
import { computeMetrics } from "@/lib/metrics";
import { formatHours, fromDateKey, toDateKey } from "@/lib/time";
import { PRIORITY_LABEL, type ImportantEmail, type Task } from "@/types";

/* ── Task row ──────────────────────────────────────────────────────────── */

export function dueLabel(task: Task, today = toDateKey(new Date())): { text: string; tone: "neg" | "accent" | "neutral" } | null {
  if (!task.dueDate) return null;
  const text = `${relativeDayLabel(fromDateKey(task.dueDate))}${task.dueTime ? ` · ${task.dueTime}` : ""}`;
  if (!task.completed && task.dueDate < today) return { text, tone: "neg" };
  if (task.dueDate === today) return { text, tone: "accent" };
  return { text, tone: "neutral" };
}

export const PRIORITY_MARK: Record<Task["priority"], string> = { high: "!!", medium: "!", low: "" };

export function TaskRow({ task, dragHandle }: { task: Task; dragHandle?: React.ReactNode }) {
  const ui = useUI();
  const due = dueLabel(task);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => ui.openTask(task)}
      onKeyDown={(e) => e.key === "Enter" && ui.openTask(task)}
      className="group flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2/70"
    >
      {dragHandle}
      <Checkbox checked={task.completed} onChange={(v) => toggleTask(task.id, v)} label={`Completar ${task.title}`} />
      <div className="min-w-0 flex-1">
        <p className={cx("truncate text-[14px]", task.completed && "text-fg-3 line-through decoration-fg-3/50")}>{task.title}</p>
        {(due || task.description) && (
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-fg-3">
            {due && <span className={cx(due.tone === "neg" && "text-neg", due.tone === "accent" && "text-accent")}>{due.text}</span>}
            {task.description && <span className="truncate">{due ? "· " : ""}{task.description}</span>}
          </p>
        )}
      </div>
      <Dot category={task.category} className="size-1.5" />
      {task.priority !== "low" && (
        <span title={`Prioridad ${PRIORITY_LABEL[task.priority].toLowerCase()}`} className={cx("w-4 text-center text-xs font-bold", task.priority === "high" ? "text-neg" : "text-fg-3")}>
          {PRIORITY_MARK[task.priority]}
        </span>
      )}
    </div>
  );
}

/** Pending first by urgency: overdue → today → upcoming → undated, then priority and manual order. */
export function sortPending(tasks: Task[]) {
  const rank = { high: 0, medium: 1, low: 2 };
  return tasks
    .filter((t) => !t.completed)
    .sort((a, b) => {
      const da = a.dueDate ?? "9999";
      const db = b.dueDate ?? "9999";
      return da.localeCompare(db) || rank[a.priority] - rank[b.priority] || a.sortOrder - b.sortOrder;
    });
}

export function PendingTasksCard({ limit = 6 }: { limit?: number }) {
  const ui = useUI();
  const { data, error, isLoading, mutate } = useTasks();
  const pending = useMemo(() => sortPending(data?.tasks ?? []), [data]);
  return (
    <Card
      title="Pendiente"
      subtitle={data ? `${pending.length} ${pending.length === 1 ? "tarea" : "tareas"}` : undefined}
      action={
        <Link href="/tareas" className="text-xs font-medium text-accent hover:underline">
          Ver todas
        </Link>
      }
    >
      {error ? (
        <ErrorNote message="No se pudieron cargar las tareas." onRetry={() => mutate()} />
      ) : isLoading ? (
        <SkeletonList rows={4} />
      ) : pending.length === 0 ? (
        <Empty title="Todo hecho" action={<button onClick={() => ui.openTask("new")} className="text-[13px] font-medium text-accent">+ Nueva tarea</button>}>
          No tienes tareas pendientes.
        </Empty>
      ) : (
        <div className="-mx-2">
          {pending.slice(0, limit).map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
          <button onClick={() => ui.openTask("new")} className="mt-1 px-2 py-1.5 text-[13px] font-medium text-fg-3 hover:text-accent">
            + Nueva tarea
          </button>
        </div>
      )}
    </Card>
  );
}

/* ── Simple weekly bars ────────────────────────────────────────────────── */

const WEEK_LETTERS = ["L", "M", "X", "J", "V", "S", "D"];

export function WeekBars({ values, todayIndex, format, color, labels = WEEK_LETTERS }: { values: number[]; todayIndex: number; format: (v: number) => string; color?: string; labels?: string[] }) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex h-28 items-end gap-2" role="img" aria-label={values.map((v, i) => `${labels[i]}: ${format(v)}`).join(", ")}>
      {values.map((v, i) => (
        <div key={i} className="group flex flex-1 flex-col items-center gap-1.5">
          <div className="relative flex w-full flex-1 items-end">
            <div
              className={cx("w-full rounded-md transition-[height] duration-500", v === 0 && "bg-surface-2")}
              style={{ height: v ? `${Math.max(6, (v / max) * 100)}%` : "4px", background: v ? (i === todayIndex ? (color ?? "var(--accent)") : "var(--surface-3)") : undefined }}
            />
            <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] text-fg-2 opacity-0 transition-opacity group-hover:opacity-100">
              {format(v)}
            </span>
          </div>
          <span className={cx("text-[11px]", i === todayIndex ? "font-semibold text-fg" : "text-fg-3")}>{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

/* ── Metrics (today / week / month) ────────────────────────────────────── */

export function MetricsCard({ now }: { now: Date }) {
  const [range, setRange] = useState<"day" | "week" | "month">("week");
  const [from, to] = range === "day" ? dayRange(now) : range === "week" ? weekRange(now) : monthRange(now);
  const agenda = useAgenda(from, to);
  const tasks = useTasks();
  const m = useMemo(() => (agenda.data && tasks.data ? computeMetrics(agenda.data.items, tasks.data.tasks, from, to) : null), [agenda.data, tasks.data, from, to]);
  const cells: [string, string][] = m
    ? [
        ["Tareas completadas", String(m.tasksDone)],
        ["Horas de estudio", formatHours(m.studyMin)],
        ["Entrenamientos", String(m.workouts)],
        ["Eventos", String(m.events)],
        ["Horas ocupadas", formatHours(m.busyMin)],
      ]
    : [];
  return (
    <Card
      title="Métricas"
      subtitle={agenda.data?.calendar.demo ? "Eventos y horas ocupadas incluyen datos de ejemplo" : "Estudio y entrenos: solo sesiones registradas"}
      action={
        <Segmented
          size="sm"
          value={range}
          onChange={setRange}
          options={[
            { value: "day", label: "Hoy" },
            { value: "week", label: "Semana" },
            { value: "month", label: "Mes" },
          ]}
        />
      }
    >
      {!m ? (
        <SkeletonList rows={2} />
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
          {cells.map(([label, value]) => (
            <div key={label}>
              <div className="tabular text-[22px] font-semibold tracking-[-0.02em]">{value}</div>
              <div className="mt-0.5 text-xs text-fg-3">{label}</div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/* ── Gmail "Importante" ────────────────────────────────────────────────── */

const MAIL_KIND: Record<ImportantEmail["kind"], { label: string; icon: typeof Mail }> = {
  appointment: { label: "Cita", icon: Calendar },
  booking: { label: "Reserva", icon: Ticket },
  confirmation: { label: "Confirmación", icon: Star },
  event: { label: "Evento", icon: Ticket },
  invoice: { label: "Factura", icon: CreditCard },
  important: { label: "Importante", icon: Mail },
};

export function ImportantCard({ me, limit = 5 }: { me?: Me; limit?: number }) {
  const connected = Boolean(me?.integrations.google.scopes.gmail);
  const enabled = connected && Boolean(me?.settings.gmailEnabled);
  const { data, error, isLoading } = useImportant(enabled);
  return (
    <Card title="Importante" subtitle={enabled ? "Gmail · solo asuntos y remitentes" : undefined}>
      {!me ? (
        <SkeletonList rows={3} />
      ) : !connected ? (
        <Empty icon={<Mail className="size-4" />} title="Gmail no conectado" action={<Link href="/ajustes?tab=integraciones" className="text-[13px] font-medium text-accent">Conectar (opcional)</Link>}>
          Detecta citas, reservas y facturas leyendo solo los asuntos. Nunca el contenido.
        </Empty>
      ) : !enabled ? (
        <Empty icon={<Mail className="size-4" />} title="Gmail en pausa">
          Actívalo en Configuración → Privacidad.
        </Empty>
      ) : error ? (
        <ErrorNote message="No se pudo consultar Gmail." />
      ) : isLoading ? (
        <SkeletonList rows={3} />
      ) : !data?.emails.length ? (
        <Empty title="Nada importante">No hay citas, reservas ni facturas recientes.</Empty>
      ) : (
        <div className="-mx-2">
          {data.emails.slice(0, limit).map((m) => {
            const k = MAIL_KIND[m.kind];
            return (
              <a key={m.id} href={m.link} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2/70">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-fg-2">
                  <k.icon className="size-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px]">{m.subject}</p>
                  <p className="truncate text-xs text-fg-3">
                    {m.from} · {relativeDayLabel(new Date(m.date))}
                  </p>
                </div>
                <Badge className="hidden sm:inline-flex">{k.label}</Badge>
                <ArrowUpRight className="size-3.5 shrink-0 text-fg-3 opacity-0 transition-opacity group-hover:opacity-100" />
              </a>
            );
          })}
        </div>
      )}
    </Card>
  );
}

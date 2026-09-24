"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useMemo, useState } from "react";
import { CalendarSourceNote, itemState, statusLabel, toggleTask } from "@/components/agenda";
import { useUI } from "@/components/shell/ui-context";
import { Badge, Button, Card, Checkbox, cx, Empty, ErrorNote, IconButton, PageHeader, Segmented, SkeletonList } from "@/components/ui";
import { ImportantCard, PendingTasksCard } from "@/components/widgets";
import { addDays, dayRange, useAgenda, useMe } from "@/hooks/data";
import { useNow } from "@/hooks/use-now";
import { fmtLongDate, fmtTime, relativeDayLabel } from "@/lib/format";
import { formatDuration, fromDateKey, minutesBetween, toDateKey } from "@/lib/time";
import { CATEGORY_LABEL, KIND_LABEL, type AgendaItem } from "@/types";

type Filter = "all" | "calendar" | "task" | "study" | "workout";
const matches = (i: AgendaItem, f: Filter) =>
  f === "all" ||
  (f === "calendar" && (i.source === "google" || i.source === "demo")) ||
  (f === "task" && i.source === "task") ||
  (f === "study" && i.kind === "study") ||
  (f === "workout" && i.kind === "workout");

export function DayTimeline({ date, filter = "all" }: { date: Date; filter?: Filter }) {
  const ui = useUI();
  const now = useNow();
  const [from, to] = dayRange(date);
  const { data, error, isLoading, mutate } = useAgenda(from, to);
  const isToday = toDateKey(date) === toDateKey(now);

  const { untimed, timed } = useMemo(() => {
    const list = (data?.items ?? []).filter((i) => matches(i, filter) && toDateKey(new Date(i.start)) === toDateKey(date));
    return { untimed: list.filter((i) => i.allDay), timed: list.filter((i) => !i.allDay) };
  }, [data, filter, date]);

  if (error) return <ErrorNote message="No se pudo cargar el día." onRetry={() => mutate()} />;
  if (isLoading) return <SkeletonList rows={6} />;

  // Build rows: items, free gaps (≥ 1h) and the "now" marker.
  const rows: ({ type: "item"; item: AgendaItem } | { type: "gap"; minutes: number; start: Date } | { type: "now" })[] = [];
  let cursor: Date | null = null;
  let nowPlaced = !isToday;
  for (const item of timed) {
    const start = new Date(item.start);
    if (!nowPlaced && start > now) {
      rows.push({ type: "now" });
      nowPlaced = true;
    }
    if (cursor && minutesBetween(cursor, start) >= 60) rows.push({ type: "gap", minutes: minutesBetween(cursor, start), start: cursor });
    rows.push({ type: "item", item });
    const end = item.end ? new Date(item.end) : start;
    if (!cursor || end > cursor) cursor = end;
  }
  if (!nowPlaced) rows.push({ type: "now" });

  return (
    <div>
      <CalendarSourceNote calendar={data?.calendar} />
      {untimed.length > 0 && (
        <div className="mb-5 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-3">Todo el día · sin hora</p>
          {untimed.map((i) => (
            <button
              key={i.id}
              onClick={() => ui.openItem(i)}
              className={cx("flex w-full items-center gap-3 rounded-xl bg-surface-2/60 px-3 py-2 text-left hover:bg-surface-2", i.demo && "demo-stripes")}
            >
              {i.source === "task" && <Checkbox checked={i.status === "done"} onChange={(v) => toggleTask(i.refId, v)} label={`Completar ${i.title}`} />}
              <span className="size-2 shrink-0 rounded-full" style={{ background: `var(--cat-${i.category})` }} />
              <span className={cx("flex-1 truncate text-sm", i.status === "done" && "text-fg-3 line-through")}>{i.title}</span>
              <span className="text-xs text-fg-3">{KIND_LABEL[i.kind]}</span>
            </button>
          ))}
        </div>
      )}
      {timed.length === 0 ? (
        <Empty
          title={isToday ? "Nada programado para hoy" : "Día libre"}
          action={
            <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => ui.openAdd({ date: toDateKey(date) })}>
              Agregar
            </Button>
          }
        >
          {filter !== "all" ? "No hay elementos con este filtro." : "No hay eventos, sesiones ni tareas con hora."}
        </Empty>
      ) : (
        <ol className="relative">
          {rows.map((row, idx) => {
            if (row.type === "now")
              return (
                <li key="now" className="relative flex items-center gap-3 py-2" aria-label="Ahora">
                  <span className="tabular w-14 shrink-0 text-right text-xs font-semibold text-accent">{fmtTime(now)}</span>
                  <span className="relative z-10 size-2.5 shrink-0 rounded-full bg-accent ring-4 ring-accent-soft" />
                  <span className="h-px flex-1 bg-accent/40" />
                </li>
              );
            if (row.type === "gap")
              return (
                <li key={`gap-${idx}`} className="flex items-center gap-3 py-1.5">
                  <span className="w-14 shrink-0" />
                  <span className="flex w-2.5 shrink-0 justify-center">
                    <span className="h-6 w-px border-l border-dashed border-line-strong" />
                  </span>
                  <span className="text-xs text-fg-3">Libre · {formatDuration(row.minutes)}</span>
                </li>
              );
            const item = row.item;
            const state = itemState(item, now);
            const duration = item.end ? minutesBetween(item.start, item.end) : null;
            const done = item.status === "done";
            return (
              <Fragment key={item.id}>
                <li className={cx("group relative flex gap-3", state === "past" && !done && "opacity-60")}>
                  <span className={cx("tabular w-14 shrink-0 pt-3 text-right text-[15px] font-medium tracking-[-0.01em]", state === "now" ? "text-accent" : "text-fg")}>
                    {fmtTime(item.start)}
                  </span>
                  <span className="relative flex w-2.5 shrink-0 justify-center">
                    <span className="absolute inset-y-0 w-px bg-line-strong" />
                    <span className="relative z-10 mt-[18px] size-2.5 rounded-full ring-4 ring-bg" style={{ background: `var(--cat-${item.category})` }} />
                  </span>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => ui.openItem(item)}
                    onKeyDown={(e) => e.key === "Enter" && ui.openItem(item)}
                    className={cx(
                      "mb-2 flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 transition-all hover:bg-surface hover:shadow-card",
                      state === "now" && "bg-surface shadow-card",
                      item.demo && "demo-stripes",
                    )}
                  >
                    {item.source === "task" && <Checkbox checked={done} onChange={(v) => toggleTask(item.refId, v)} label={`Completar ${item.title}`} />}
                    <div className="min-w-0 flex-1">
                      <p className={cx("truncate text-[15px] font-medium", done && "text-fg-3 line-through")}>{item.title}</p>
                      <p className="mt-0.5 truncate text-xs text-fg-3">
                        {item.end ? `${fmtTime(item.start)} – ${fmtTime(item.end)}` : "Sin hora de fin"}
                        {duration ? ` · ${formatDuration(duration)}` : ""} · {KIND_LABEL[item.kind]}
                        {item.kind === "event" || item.kind === "task" ? ` · ${CATEGORY_LABEL[item.category]}` : ""}
                        {item.location ? ` · ${item.location}` : ""}
                      </p>
                    </div>
                    {state === "now" && <Badge tone="accent">Ahora</Badge>}
                    {item.demo && <Badge tone="demo">Ejemplo</Badge>}
                    {!item.demo && state !== "now" && (done || item.source !== "google") && (
                      <Badge tone={done ? "pos" : "neutral"} className="hidden sm:inline-flex">
                        {statusLabel[item.status]}
                      </Badge>
                    )}
                  </div>
                </li>
              </Fragment>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function useDateParam(): [Date, (d: Date) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const raw = params.get("date");
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? fromDateKey(raw) : new Date();
  return [date, (d) => router.replace(`?date=${toDateKey(d)}`, { scroll: false })];
}

export function TimelineView() {
  const [date, setDate] = useDateParam();
  const [filter, setFilter] = useState<Filter>("all");
  const today = new Date();
  return (
    <div>
      <PageHeader
        title="Timeline"
        subtitle={`${relativeDayLabel(date, today) !== fmtLongDate(date) ? `${relativeDayLabel(date, today)} · ` : ""}${fmtLongDate(date)}`}
        action={
          <>
            <IconButton label="Día anterior" onClick={() => setDate(addDays(date, -1))}>
              <ChevronLeft className="size-4" />
            </IconButton>
            <Button size="sm" onClick={() => setDate(new Date())} disabled={toDateKey(date) === toDateKey(today)}>
              Hoy
            </Button>
            <IconButton label="Día siguiente" onClick={() => setDate(addDays(date, 1))}>
              <ChevronRight className="size-4" />
            </IconButton>
            <input
              type="date"
              aria-label="Elegir fecha"
              value={toDateKey(date)}
              onChange={(e) => e.target.value && setDate(fromDateKey(e.target.value))}
              className="h-8 rounded-full bg-surface-2 px-3 text-[13px] text-fg-2 outline-none"
            />
          </>
        }
      />
      <div className="mb-6 overflow-x-auto">
        <Segmented
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Todo" },
            { value: "calendar", label: "Calendario" },
            { value: "task", label: "Tareas" },
            { value: "study", label: "Estudio" },
            { value: "workout", label: "Deporte" },
          ]}
        />
      </div>
      <div className="max-w-3xl">
        <DayTimeline date={date} filter={filter} />
      </div>
    </div>
  );
}

export function TodayView() {
  const now = useNow();
  const { data: me } = useMe();
  const ui = useUI();
  return (
    <div>
      <PageHeader
        title="Hoy"
        subtitle={fmtLongDate(now)}
        action={
          <Button variant="primary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => ui.openAdd({ date: toDateKey(now) })}>
            Agregar
          </Button>
        }
      />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <Card title="Tu día">
          <DayTimeline date={now} />
        </Card>
        <div className="space-y-5">
          <PendingTasksCard limit={8} />
          <ImportantCard me={me} />
          <p className="px-1 text-xs text-fg-3">
            Mañana: <button className="font-medium text-accent" onClick={() => ui.openAdd({ date: toDateKey(addDays(now, 1)) })}>planificar algo</button>
          </p>
        </div>
      </div>
    </div>
  );
}

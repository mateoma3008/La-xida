"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarSourceNote } from "@/components/agenda";
import { useUI } from "@/components/shell/ui-context";
import { Button, cx, ErrorNote, IconButton, Segmented, Skeleton } from "@/components/ui";
import { addDays, dayRange, monthRange, useAgenda, weekRange } from "@/hooks/data";
import { useNow } from "@/hooks/use-now";
import { cap, fmtLongDate, fmtTime } from "@/lib/format";
import { plusMinutes } from "@/lib/nlp";
import { toDateKey } from "@/lib/time";
import type { AgendaItem } from "@/types";

type View = "day" | "week" | "month";
const HOUR = 52; // px per hour
const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const blockStyle = (item: AgendaItem) => ({
  backgroundColor: `color-mix(in srgb, var(--cat-${item.category}) ${item.status === "done" ? 8 : 15}%, var(--surface))`,
  borderLeft: `3px solid var(--cat-${item.category})`,
});

function monthGridRange(d: Date): [Date, Date] {
  const [first] = monthRange(d);
  const start = weekRange(first)[0];
  return [start, addDays(start, 42)];
}

export function CalendarView() {
  const [view, setView] = useState<View>(() => (typeof window !== "undefined" && window.innerWidth < 768 ? "day" : "week"));
  const [cursor, setCursor] = useState(() => new Date());
  const [from, to] = view === "day" ? dayRange(cursor) : view === "week" ? weekRange(cursor) : monthGridRange(cursor);
  const { data, error, isLoading, mutate } = useAgenda(from, to);
  const items = useMemo(() => data?.items ?? [], [data]);

  const step = (dir: 1 | -1) =>
    setCursor((c) => (view === "day" ? addDays(c, dir) : view === "week" ? addDays(c, 7 * dir) : new Date(c.getFullYear(), c.getMonth() + dir, 1)));

  const title =
    view === "day"
      ? fmtLongDate(cursor)
      : view === "month"
        ? cap(cursor.toLocaleDateString("es-ES", { month: "long", year: "numeric" }))
        : (() => {
            const end = addDays(from, 6);
            const sameMonth = from.getMonth() === end.getMonth();
            return `${from.getDate()}${sameMonth ? "" : ` ${from.toLocaleDateString("es-ES", { month: "short" }).replace(".", "")}`} – ${end.getDate()} ${end.toLocaleDateString("es-ES", { month: "long" })}`;
          })();

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="min-w-0 text-[22px] font-semibold tracking-[-0.025em] sm:text-[26px]">{title}</h1>
        </div>
        <div className="flex items-center gap-1.5">
          <IconButton label="Anterior" onClick={() => step(-1)}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <Button size="sm" onClick={() => setCursor(new Date())}>
            Hoy
          </Button>
          <IconButton label="Siguiente" onClick={() => step(1)}>
            <ChevronRight className="size-4" />
          </IconButton>
          <Segmented
            size="sm"
            className="ml-2"
            value={view}
            onChange={setView}
            options={[
              { value: "day", label: "Día" },
              { value: "week", label: "Semana" },
              { value: "month", label: "Mes" },
            ]}
          />
        </div>
      </div>
      <CalendarSourceNote calendar={data?.calendar} />
      {error ? (
        <ErrorNote message="No se pudo cargar el calendario." onRetry={() => mutate()} />
      ) : isLoading && !data ? (
        <Skeleton className="h-[60vh] rounded-2xl" />
      ) : view === "month" ? (
        <MonthGrid start={from} month={cursor.getMonth()} items={items} onPickDay={(d) => (setCursor(d), setView("day"))} />
      ) : (
        <TimeGrid days={view === "day" ? [from] : Array.from({ length: 7 }, (_, i) => addDays(from, i))} items={items} />
      )}
    </div>
  );
}

type Placed = { item: AgendaItem; top: number; height: number; col: number; cols: number };

function layoutDay(items: AgendaItem[], day: Date): Placed[] {
  const dayStart = day.getTime();
  const dayEnd = addDays(day, 1).getTime();
  const evs = items
    .filter((i) => !i.allDay)
    .map((i) => {
      const s = new Date(i.start).getTime();
      const e = i.end ? new Date(i.end).getTime() : s + 30 * 60000;
      return { item: i, s, e: Math.max(e, s + 15 * 60000) };
    })
    .filter((x) => x.s < dayEnd && x.e > dayStart)
    .map((x) => {
      const top = ((Math.max(x.s, dayStart) - dayStart) / 3600000) * HOUR;
      const bottom = ((Math.min(x.e, dayEnd) - dayStart) / 3600000) * HOUR;
      return { item: x.item, top, bottom: Math.max(bottom, top + 22), col: 0, cols: 1 };
    })
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom);

  const out: Placed[] = [];
  let cluster: typeof evs = [];
  let clusterEnd = -1;
  const flush = () => {
    const colEnds: number[] = [];
    for (const ev of cluster) {
      let c = colEnds.findIndex((end) => end <= ev.top);
      if (c === -1) {
        c = colEnds.length;
        colEnds.push(ev.bottom);
      } else colEnds[c] = ev.bottom;
      ev.col = c;
    }
    for (const ev of cluster) out.push({ item: ev.item, top: ev.top, height: ev.bottom - ev.top, col: ev.col, cols: colEnds.length });
    cluster = [];
  };
  for (const ev of evs) {
    if (ev.top >= clusterEnd) {
      flush();
      clusterEnd = -1;
    }
    cluster.push(ev);
    clusterEnd = Math.max(clusterEnd, ev.bottom);
  }
  flush();
  return out;
}

function TimeGrid({ days, items }: { days: Date[]; items: AgendaItem[] }) {
  const ui = useUI();
  const now = useNow();
  const scroller = useRef<HTMLDivElement>(null);
  const todayKey = toDateKey(now);

  useEffect(() => {
    // Start at 07:00; late in the evening, scroll so that "now" stays visible.
    const h = now.getHours() >= 19 ? now.getHours() - 9 : 7;
    scroller.current?.scrollTo({ top: h * HOUR - 8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allDay = days.map((d) => items.filter((i) => i.allDay && toDateKey(new Date(i.start)) === toDateKey(d)));
  const hasAllDay = allDay.some((l) => l.length);
  const cols = `56px repeat(${days.length}, minmax(0, 1fr))`;

  function onSlotClick(e: React.MouseEvent<HTMLDivElement>, day: Date) {
    if (e.target !== e.currentTarget) return;
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const minutes = Math.min(23 * 60 + 30, Math.max(0, Math.floor((y / HOUR) * 2) * 30));
    const start = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    ui.openAdd({ date: toDateKey(day), startTime: start, endTime: plusMinutes(start, 60), target: "event" });
  }

  return (
    <div className="overflow-hidden rounded-2xl bg-surface shadow-card">
      {/* Day headers */}
      <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
        <div />
        {days.map((d) => {
          const isToday = toDateKey(d) === todayKey;
          return (
            <div key={d.toISOString()} className="flex flex-col items-center gap-0.5 py-2.5">
              <span className={cx("text-[11px] font-medium uppercase tracking-wide", isToday ? "text-accent" : "text-fg-3")}>{WEEKDAYS[(d.getDay() + 6) % 7]}</span>
              <span className={cx("tabular flex size-7 items-center justify-center rounded-full text-[15px] font-semibold", isToday && "bg-accent text-accent-fg")}>{d.getDate()}</span>
            </div>
          );
        })}
      </div>
      {hasAllDay && (
        <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
          <div className="pr-2 pt-1.5 text-right text-[10px] text-fg-3">día</div>
          {allDay.map((list, idx) => (
            <div key={idx} className="space-y-0.5 border-l border-line p-1">
              {list.map((i) => (
                <button key={i.id} onClick={() => ui.openItem(i)} className={cx("block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11.5px]", i.demo && "demo-stripes", i.status === "done" && "line-through opacity-60")} style={blockStyle(i)}>
                  {i.title}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      {/* Hours */}
      <div ref={scroller} className="relative max-h-[calc(100dvh-240px)] min-h-[420px] overflow-y-auto">
        <div className="grid" style={{ gridTemplateColumns: cols, height: 24 * HOUR }}>
          <div className="relative">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="tabular absolute right-2 -translate-y-1/2 text-[10.5px] text-fg-3" style={{ top: h * HOUR }}>
                {h === 0 ? "" : `${String(h).padStart(2, "0")}:00`}
              </span>
            ))}
          </div>
          {days.map((day) => {
            const placed = layoutDay(items, day);
            const isToday = toDateKey(day) === todayKey;
            return (
              <div
                key={day.toISOString()}
                className="relative cursor-cell border-l border-line"
                style={{ backgroundImage: `repeating-linear-gradient(to bottom, var(--line) 0 1px, transparent 1px ${HOUR}px)` }}
                onClick={(e) => onSlotClick(e, day)}
                aria-label={`Crear evento el ${fmtLongDate(day)}`}
              >
                {placed.map(({ item, top, height, col, cols: n }) => (
                  <button
                    key={item.id}
                    onClick={() => ui.openItem(item)}
                    className={cx(
                      "absolute overflow-hidden rounded-lg px-1.5 py-1 text-left transition-[filter] hover:brightness-95 dark:hover:brightness-125",
                      item.demo && "demo-stripes",
                      item.status === "done" && "opacity-60",
                    )}
                    style={{ top: top + 1, height: height - 2, left: `calc(${(col / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)`, ...blockStyle(item) }}
                  >
                    <p className={cx("truncate text-[12px] font-medium leading-tight", item.status === "done" && "line-through")}>{item.title}</p>
                    {height > 34 && <p className="tabular truncate text-[10.5px] text-fg-2">{fmtTime(item.start)}{item.end ? ` – ${fmtTime(item.end)}` : ""}</p>}
                  </button>
                ))}
                {isToday && (
                  <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR }}>
                    <span className="-ml-1 size-2 rounded-full bg-accent" />
                    <span className="h-px flex-1 bg-accent" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MonthGrid({ start, month, items, onPickDay }: { start: Date; month: number; items: AgendaItem[]; onPickDay: (d: Date) => void }) {
  const ui = useUI();
  const todayKey = toDateKey(new Date());
  const byDay = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const i of items) {
      const k = toDateKey(new Date(i.start));
      map.set(k, [...(map.get(k) ?? []), i]);
    }
    return map;
  }, [items]);

  return (
    <div className="overflow-hidden rounded-2xl bg-surface shadow-card">
      <div className="grid grid-cols-7 border-b border-line">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-2 text-center text-[11px] font-medium uppercase tracking-wide text-fg-3">
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: 42 }, (_, idx) => {
          const d = addDays(start, idx);
          const key = toDateKey(d);
          const list = byDay.get(key) ?? [];
          const inMonth = d.getMonth() === month;
          return (
            <div
              key={key}
              onClick={(e) => e.target === e.currentTarget && ui.openAdd({ date: key })}
              className={cx("min-h-[92px] cursor-cell border-b border-l border-line p-1.5 sm:min-h-[112px]", idx % 7 === 0 && "border-l-0", !inMonth && "bg-surface-2/40")}
            >
              <button
                onClick={() => onPickDay(d)}
                className={cx(
                  "tabular mb-1 flex size-6 items-center justify-center rounded-full text-[12px] font-medium hover:bg-surface-2",
                  key === todayKey && "bg-accent text-accent-fg hover:bg-accent",
                  !inMonth && "text-fg-3",
                )}
              >
                {d.getDate()}
              </button>
              <div className="space-y-0.5">
                {list.slice(0, 3).map((i) => (
                  <button
                    key={i.id}
                    onClick={() => ui.openItem(i)}
                    className={cx("flex w-full items-center gap-1 truncate rounded px-1 text-left text-[11px] hover:bg-surface-2", i.status === "done" && "text-fg-3 line-through")}
                  >
                    <span className="size-1.5 shrink-0 rounded-full" style={{ background: `var(--cat-${i.category})` }} />
                    <span className="hidden text-fg-3 sm:inline">{i.allDay ? "" : fmtTime(i.start)}</span>
                    <span className="truncate">{i.title}</span>
                  </button>
                ))}
                {list.length > 3 && (
                  <button onClick={() => onPickDay(d)} className="px-1 text-[11px] font-medium text-fg-3 hover:text-accent">
                    +{list.length - 3} más
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

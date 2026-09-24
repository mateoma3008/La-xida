"use client";

import { CalendarOff, Info } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { useUI } from "@/components/shell/ui-context";
import { Badge, Checkbox, cx } from "@/components/ui";
import { revalidate } from "@/hooks/data";
import { api } from "@/lib/api";
import { fmtTime } from "@/lib/format";
import { formatDuration, minutesBetween, toDateKey } from "@/lib/time";
import { CATEGORY_LABEL, KIND_LABEL, type AgendaItem, type AgendaResponse } from "@/types";

export const statusLabel: Record<AgendaItem["status"], string> = {
  pending: "Pendiente",
  done: "Hecho",
  confirmed: "Confirmado",
  tentative: "Provisional",
  planned: "Planificado",
};

export async function toggleTask(id: string, completed: boolean) {
  try {
    await api("PATCH", `/api/tasks/${id}`, { completed });
    await revalidate("/api/tasks", "/api/agenda");
    if (completed) toast.success("Tarea completada");
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "No se pudo actualizar");
  }
}

export function itemState(item: AgendaItem, now = new Date()): "past" | "now" | "upcoming" {
  const start = new Date(item.start);
  const end = item.end ? new Date(item.end) : new Date(start.getTime() + 30 * 60000);
  if (item.allDay) return toDateKey(start) < toDateKey(now) ? "past" : "upcoming";
  if (end <= now) return "past";
  if (start <= now) return "now";
  return "upcoming";
}

export function AgendaRow({ item, compact, now = new Date() }: { item: AgendaItem; compact?: boolean; now?: Date }) {
  const ui = useUI();
  const state = itemState(item, now);
  const done = item.status === "done";
  const duration = item.end && !item.allDay ? minutesBetween(item.start, item.end) : null;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => ui.openItem(item)}
      onKeyDown={(e) => e.key === "Enter" && ui.openItem(item)}
      className={cx(
        "group relative flex cursor-pointer items-center gap-3 rounded-xl px-2 transition-colors hover:bg-surface-2/70",
        compact ? "py-1.5" : "py-2.5",
        state === "past" && !done && "opacity-60",
        item.demo && "demo-stripes",
      )}
    >
      <div className={cx("tabular w-12 shrink-0 text-[13px]", state === "now" ? "font-semibold text-accent" : "text-fg-2")}>
        {item.allDay ? <span className="text-[11px] text-fg-3">Día</span> : fmtTime(item.start)}
      </div>
      <div className="h-8 w-[3px] shrink-0 rounded-full" style={{ background: `var(--cat-${item.category})`, opacity: done ? 0.35 : 1 }} />
      {item.source === "task" && <Checkbox checked={done} onChange={(v) => toggleTask(item.refId, v)} label={`Completar ${item.title}`} />}
      <div className="min-w-0 flex-1">
        <p className={cx("truncate text-[14px] leading-tight", done && "text-fg-3 line-through decoration-fg-3/50")}>{item.title}</p>
        {!compact && (
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-fg-3">
            <span>{KIND_LABEL[item.kind]}</span>
            {item.kind !== "study" && item.kind !== "workout" && <span>· {CATEGORY_LABEL[item.category]}</span>}
            {duration ? <span>· {formatDuration(duration)}</span> : null}
            {item.location && <span className="truncate">· {item.location}</span>}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {state === "now" && <Badge tone="accent">Ahora</Badge>}
        {item.demo && <Badge tone="demo">Ejemplo</Badge>}
        {!compact && !item.demo && state !== "now" && (done || item.status === "tentative" || item.status === "planned" || item.source === "task") && (
          <Badge tone={done ? "pos" : item.status === "tentative" ? "warn" : "neutral"}>{statusLabel[item.status]}</Badge>
        )}
      </div>
    </div>
  );
}

/** Banner that explains where the calendar data comes from. */
export function CalendarSourceNote({ calendar }: { calendar?: AgendaResponse["calendar"] }) {
  if (!calendar) return null;
  if (calendar.error)
    return (
      <p className="mb-3 flex items-center gap-2 rounded-xl bg-warn/10 px-3 py-2 text-xs text-warn">
        <Info className="size-3.5 shrink-0" /> Google Calendar no responde ahora mismo. Se muestran solo tus datos locales.
      </p>
    );
  if (calendar.demo)
    return (
      <p className="demo-stripes mb-3 flex items-center gap-2 rounded-xl border border-dashed border-line-strong px-3 py-2 text-xs text-fg-2">
        <CalendarOff className="size-3.5 shrink-0" />
        <span>
          Eventos de <b className="font-medium">ejemplo</b>: Google Calendar no está conectado.{" "}
          <Link href="/ajustes?tab=integraciones" className="font-medium text-accent">
            Conectar
          </Link>
        </span>
      </p>
    );
  return null;
}

export function groupByDay(items: AgendaItem[]): [string, AgendaItem[]][] {
  const map = new Map<string, AgendaItem[]>();
  for (const it of items) {
    const key = toDateKey(new Date(it.start));
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(it);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}


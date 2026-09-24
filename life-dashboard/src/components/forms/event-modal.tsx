"use client";

import { Calendar, CheckCircle2, ExternalLink, MapPin, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, Button, Dot, Modal } from "@/components/ui";
import { revalidate, type Me } from "@/hooks/data";
import { api } from "@/lib/api";
import { fmtTime, relativeDayLabel } from "@/lib/format";
import { formatDuration, minutesBetween, toDateKey, toTimeKey } from "@/lib/time";
import { CATEGORY_LABEL, KIND_LABEL, type AgendaItem, type WorkoutType } from "@/types";
import { EventFields, toEventInput, type ItemForm } from "./fields";

function guessWorkoutType(title: string): WorkoutType {
  const t = title.toLowerCase();
  if (/f[uú]tbol|partido/.test(t)) return "football";
  if (/gym|gimnasio|pesas|pecho|espalda|pierna|hombro/.test(t)) return "gym";
  if (/correr|running|carrera/.test(t)) return "running";
  if (/bici|ciclismo/.test(t)) return "cycling";
  if (/nata|nadar|piscina/.test(t)) return "swimming";
  if (/caminar|andar|paseo/.test(t)) return "walking";
  return "other";
}

export function EventModal({ item, onClose, me }: { item: AgendaItem | null; onClose: () => void; me?: Me }) {
  if (!item) return null;
  return <EventModalInner key={item.id} item={item} onClose={onClose} me={me} />;
}

function EventModalInner({ item, onClose, me }: { item: AgendaItem; onClose: () => void; me?: Me }) {
  const start = new Date(item.start);
  const end = item.end ? new Date(item.end) : null;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [form, setForm] = useState<ItemForm>({
    title: item.title,
    date: toDateKey(start),
    startTime: item.allDay ? "" : toTimeKey(start),
    endTime: end && !item.allDay ? toTimeKey(end) : "",
    allDay: item.allDay,
    description: item.description ?? "",
    location: item.location ?? "",
    calendarId: item.calendarId ?? "",
    reminder: "default",
    category: item.category,
    priority: "medium",
  });
  const set = <K extends keyof ItemForm>(k: K, v: ItemForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const tz = me?.settings.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const duration = end && !item.allDay ? minutesBetween(start, end) : null;

  async function run(label: string, fn: () => Promise<unknown>, success: string) {
    setBusy(label);
    try {
      await fn();
      toast.success(success);
      await revalidate("/api/agenda", "/api/study", "/api/workouts", "/api/tasks");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Algo salió mal");
    } finally {
      setBusy(null);
    }
  }

  const eventUrl = `/api/calendar/events/${encodeURIComponent(item.refId)}?calendarId=${encodeURIComponent(item.calendarId ?? "primary")}`;
  const save = () => run("save", () => api("PATCH", eventUrl, toEventInput(form, tz)), "Evento actualizado");
  const remove = () => {
    if (!confirm(`¿Eliminar «${item.title}»?`)) return;
    if (item.source === "google") return run("delete", () => api("DELETE", eventUrl), "Evento eliminado de Google Calendar");
    if (item.source === "study") return run("delete", () => api("DELETE", `/api/study/sessions/${item.refId}`), "Sesión eliminada");
    if (item.source === "workout") return run("delete", () => api("DELETE", `/api/workouts/${item.refId}`), "Entrenamiento eliminado");
  };
  const markDone = () => {
    if (item.source === "study") return run("done", () => api("PATCH", `/api/study/sessions/${item.refId}`, { status: "done" }), "Sesión completada");
    if (item.source === "workout") return run("done", () => api("PATCH", `/api/workouts/${item.refId}`, { status: "done" }), "Entrenamiento completado");
    const durationMin = Math.max(1, duration ?? 60);
    if (item.kind === "study")
      return run("done", () => api("POST", "/api/study/sessions", { startedAt: item.start, durationMin, status: "done", googleEventId: item.refId }), "Sesión registrada");
    return run(
      "done",
      () => api("POST", "/api/workouts", { type: guessWorkoutType(item.title), title: item.title, startedAt: item.start, durationMin, status: "done", googleEventId: item.refId }),
      "Entrenamiento registrado",
    );
  };

  const canMarkDone =
    item.status !== "done" &&
    ((item.source === "google" && (item.kind === "study" || item.kind === "workout") && start <= new Date()) ||
      ((item.source === "study" || item.source === "workout") && item.status === "planned"));
  const editable = item.source === "google";

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? "Editar evento" : KIND_LABEL[item.kind]}
      footer={
        editing ? (
          <>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={save} loading={busy === "save"} disabled={!form.title.trim() || !form.date || (!form.allDay && !form.startTime)}>
              Guardar cambios
            </Button>
          </>
        ) : item.demo ? (
          <Button onClick={onClose}>Cerrar</Button>
        ) : (
          <>
            {(editable || item.source === "study" || item.source === "workout") && (
              <Button variant="danger" icon={<Trash2 className="size-3.5" />} onClick={remove} loading={busy === "delete"} className="mr-auto">
                Eliminar
              </Button>
            )}
            {canMarkDone && (
              <Button icon={<CheckCircle2 className="size-3.5" />} onClick={markDone} loading={busy === "done"}>
                Marcar como hecho
              </Button>
            )}
            {editable && (
              <Button variant="primary" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(true)}>
                Editar
              </Button>
            )}
          </>
        )
      }
    >
      {editing ? (
        <EventFields form={form} set={set} mode="event" calendarsEnabled />
      ) : (
        <div className="space-y-4">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              {item.demo && <Badge tone="demo">Ejemplo</Badge>}
              <Badge>
                <Dot category={item.category} className="size-1.5" />
                {CATEGORY_LABEL[item.category]}
              </Badge>
              {item.status === "done" && <Badge tone="pos">Hecho</Badge>}
              {item.status === "planned" && <Badge>Planificado</Badge>}
              {item.status === "tentative" && <Badge tone="warn">Provisional</Badge>}
            </div>
            <p className="mt-2 text-xl font-semibold tracking-[-0.02em]">{item.title}</p>
            <p className="mt-1 text-sm text-fg-2">
              {relativeDayLabel(start)} · {item.allDay ? "Todo el día" : `${fmtTime(start)}${end ? ` – ${fmtTime(end)}` : ""}`}
              {duration ? ` · ${formatDuration(duration)}` : ""}
            </p>
          </div>
          {(item.location || item.calendarName) && (
            <div className="space-y-2 text-sm text-fg-2">
              {item.location && (
                <p className="flex items-center gap-2">
                  <MapPin className="size-4 text-fg-3" />
                  {item.location}
                </p>
              )}
              {item.calendarName && (
                <p className="flex items-center gap-2">
                  <Calendar className="size-4 text-fg-3" />
                  {item.calendarName}
                </p>
              )}
            </div>
          )}
          {item.description && <p className="whitespace-pre-wrap rounded-xl bg-surface-2/70 p-3 text-sm text-fg-2">{item.description}</p>}
          {item.demo && <p className="text-[13px] text-fg-3">Evento de ejemplo para ver cómo queda la app. Desaparece al conectar Google Calendar (o desactívalo en Ajustes).</p>}
          {item.htmlLink && (
            <a href={item.htmlLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline">
              Abrir en Google Calendar <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
      )}
    </Modal>
  );
}

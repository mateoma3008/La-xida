"use client";

import { CalendarPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, Button, Checkbox, Modal } from "@/components/ui";
import { revalidate, type Me } from "@/hooks/data";
import { api } from "@/lib/api";
import { plusMinutes } from "@/lib/nlp";
import { minutesBetween } from "@/lib/time";
import type { Task } from "@/types";
import { EventFields, toEventInput, type ItemForm } from "./fields";

type State = { task: Task | "new"; defaults?: Partial<Task> } | null;

export function TaskModal({ state, onClose, me }: { state: State; onClose: () => void; me?: Me }) {
  if (!state) return null;
  return <TaskModalInner state={state} onClose={onClose} me={me} />;
}

function TaskModalInner({ state, onClose, me }: { state: NonNullable<State>; onClose: () => void; me?: Me }) {
  const existing = state.task === "new" ? null : state.task;
  const init = { ...state.defaults, ...(existing ?? {}) };
  const [form, setForm] = useState<ItemForm>({
    title: init.title ?? "",
    date: init.dueDate ?? "",
    startTime: init.dueTime ?? "",
    endTime: init.dueTime && init.durationMin ? plusMinutes(init.dueTime, init.durationMin) : "",
    allDay: false,
    description: init.description ?? "",
    location: "",
    calendarId: "",
    reminder: "default",
    category: init.category ?? "personal",
    priority: init.priority ?? "medium",
  });
  const [completed, setCompleted] = useState(existing?.completed ?? false);
  const [mode, setMode] = useState<"task" | "event">("task");
  const [busy, setBusy] = useState<string | null>(null);
  const set = <K extends keyof ItemForm>(k: K, v: ItemForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const calendarConnected = Boolean(me?.integrations.google.scopes.calendar);
  const tz = me?.settings.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  async function run(label: string, fn: () => Promise<unknown>, success: string) {
    setBusy(label);
    try {
      await fn();
      toast.success(success);
      await revalidate("/api/tasks", "/api/agenda");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Algo salió mal");
    } finally {
      setBusy(null);
    }
  }

  const payload = () => {
    const d = form.startTime && form.endTime ? minutesBetween(`2000-01-01T${form.startTime}`, `2000-01-01T${form.endTime}`) : null;
    return {
      title: form.title.trim(),
      description: form.description || null,
      dueDate: form.date || null,
      dueTime: form.date && form.startTime ? form.startTime : null,
      durationMin: d && d > 0 ? d : null,
      priority: form.priority,
      category: form.category,
      completed,
    };
  };

  const save = () =>
    existing
      ? run("save", () => api("PATCH", `/api/tasks/${existing.id}`, payload()), "Tarea guardada")
      : run("save", () => api("POST", "/api/tasks", payload()), "Tarea creada");

  const remove = () => {
    if (existing && confirm(`¿Borrar «${existing.title}»?`)) run("delete", () => api("DELETE", `/api/tasks/${existing.id}`), "Tarea borrada");
  };

  const convert = () => {
    if (!existing) return;
    const f = { ...form, startTime: form.startTime || "17:00", endTime: form.endTime || plusMinutes(form.startTime || "17:00", 60) };
    run("convert", () => api("POST", `/api/tasks/${existing.id}/to-event`, toEventInput(f, tz)), "Tarea añadida a Google Calendar");
  };

  if (mode === "event" && existing) {
    return (
      <Modal
        open
        onClose={onClose}
        title="Convertir en evento"
        footer={
          <>
            <Button variant="ghost" onClick={() => setMode("task")}>
              Volver
            </Button>
            <Button variant="primary" onClick={convert} loading={busy === "convert"} disabled={!form.date}>
              Crear en Google Calendar
            </Button>
          </>
        }
      >
        <p className="mb-4 text-[13px] text-fg-2">La tarea se mantiene en tu lista y queda enlazada al evento.</p>
        <EventFields form={{ ...form, startTime: form.startTime || "17:00", endTime: form.endTime || plusMinutes(form.startTime || "17:00", 60) }} set={set} mode="event" calendarsEnabled />
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={existing ? "Tarea" : "Nueva tarea"}
      footer={
        <>
          {existing && (
            <Button variant="danger" icon={<Trash2 className="size-3.5" />} onClick={remove} loading={busy === "delete"} className="mr-auto">
              Borrar
            </Button>
          )}
          {existing && !existing.googleEventId && (
            <Button
              icon={<CalendarPlus className="size-3.5" />}
              onClick={() => setMode("event")}
              disabled={!calendarConnected}
              title={calendarConnected ? undefined : "Conecta Google Calendar en Ajustes"}
            >
              <span className="hidden sm:inline">Convertir en evento</span>
              <span className="sm:hidden">Evento</span>
            </Button>
          )}
          <Button variant="primary" onClick={save} loading={busy === "save"} disabled={!form.title.trim()}>
            Guardar
          </Button>
        </>
      }
    >
      {existing && (
        <div className="mb-4 flex items-center gap-2.5">
          <Checkbox checked={completed} onChange={setCompleted} label="Completada" />
          <span className="text-sm text-fg-2">{completed ? "Completada" : "Pendiente"}</span>
          {existing.googleEventId && <Badge tone="accent">En Google Calendar</Badge>}
        </div>
      )}
      <EventFields form={form} set={set} mode="task" calendarsEnabled={false} />
    </Modal>
  );
}

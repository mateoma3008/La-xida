"use client";

import { Field, Input, Select, Textarea } from "@/components/ui";
import { useCalendars } from "@/hooks/data";
import { CATEGORIES, CATEGORY_LABEL, PRIORITIES, PRIORITY_LABEL, type Category, type EventInput, type Priority } from "@/types";
import { addDaysToDate } from "@/lib/time";
import { combineLocal } from "@/lib/time";

export type ItemForm = {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  description: string;
  location: string;
  calendarId: string;
  reminder: string; // "default" | "none" | minutes
  category: Category;
  priority: Priority;
};

export const REMINDERS = [
  { value: "default", label: "Por defecto del calendario" },
  { value: "none", label: "Sin recordatorio" },
  { value: "5", label: "5 min antes" },
  { value: "10", label: "10 min antes" },
  { value: "15", label: "15 min antes" },
  { value: "30", label: "30 min antes" },
  { value: "60", label: "1 hora antes" },
  { value: "1440", label: "1 día antes" },
];

export function reminderValue(r: string): number | null | undefined {
  if (r === "default") return undefined;
  if (r === "none") return null;
  return Number(r);
}

export function toEventInput(f: ItemForm, timeZone: string): EventInput {
  const reminderMin = reminderValue(f.reminder);
  if (f.allDay) {
    return {
      title: f.title.trim(),
      start: f.date,
      end: addDaysToDate(f.date, 1),
      allDay: true,
      description: f.description || undefined,
      location: f.location || undefined,
      calendarId: f.calendarId || undefined,
      category: f.category,
      timeZone,
      ...(reminderMin !== undefined ? { reminderMin } : {}),
    };
  }
  const start = combineLocal(f.date, f.startTime);
  let end = combineLocal(f.date, f.endTime || f.startTime);
  if (end <= start) end = new Date(start.getTime() + 60 * 60000);
  return {
    title: f.title.trim(),
    start: start.toISOString(),
    end: end.toISOString(),
    allDay: false,
    description: f.description || undefined,
    location: f.location || undefined,
    calendarId: f.calendarId || undefined,
    category: f.category,
    timeZone,
    ...(reminderMin !== undefined ? { reminderMin } : {}),
  };
}

export function EventFields({
  form,
  set,
  mode,
  calendarsEnabled,
}: {
  form: ItemForm;
  set: <K extends keyof ItemForm>(k: K, v: ItemForm[K]) => void;
  mode: "event" | "task";
  calendarsEnabled: boolean;
}) {
  const { data: cal } = useCalendars(calendarsEnabled && mode === "event");
  const writable = cal?.calendars.filter((c) => c.accessRole === "owner" || c.accessRole === "writer") ?? [];

  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Título" className="col-span-2">
        <Input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Ej. Estudiar matemáticas" maxLength={300} />
      </Field>
      <Field label="Fecha" className="col-span-2 sm:col-span-1">
        <Input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} required={mode === "event"} />
      </Field>
      <div className="col-span-2 grid grid-cols-2 gap-3 sm:col-span-1">
        <Field label={mode === "task" ? "Hora (opcional)" : "Inicio"}>
          <Input type="time" value={form.startTime} disabled={form.allDay} onChange={(e) => set("startTime", e.target.value)} />
        </Field>
        <Field label="Fin">
          <Input type="time" value={form.endTime} disabled={form.allDay || (mode === "task" && !form.startTime)} onChange={(e) => set("endTime", e.target.value)} />
        </Field>
      </div>
      {mode === "event" && (
        <label className="col-span-2 flex items-center gap-2 text-[13px] text-fg-2">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={form.allDay} onChange={(e) => set("allDay", e.target.checked)} />
          Todo el día
        </label>
      )}
      <Field label="Categoría">
        <Select value={form.category} onChange={(e) => set("category", e.target.value as Category)}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </Select>
      </Field>
      {mode === "task" ? (
        <Field label="Prioridad">
          <Select value={form.priority} onChange={(e) => set("priority", e.target.value as Priority)}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <Field label="Recordatorio">
          <Select value={form.reminder} onChange={(e) => set("reminder", e.target.value)}>
            {REMINDERS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {mode === "event" && (
        <>
          <Field label="Ubicación">
            <Input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="Opcional" maxLength={500} />
          </Field>
          <Field label="Calendario">
            <Select value={form.calendarId} onChange={(e) => set("calendarId", e.target.value)} disabled={!writable.length}>
              <option value="">Principal</option>
              {writable
                .filter((c) => !c.primary)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.summary}
                  </option>
                ))}
            </Select>
          </Field>
        </>
      )}
      <Field label="Descripción" className="col-span-2">
        <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Opcional" rows={2} maxLength={5000} />
      </Field>
    </div>
  );
}

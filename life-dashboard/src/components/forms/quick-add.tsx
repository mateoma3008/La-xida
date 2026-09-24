"use client";

import { CalendarPlus, CheckCircle2, ChevronDown, ListTodo, Sparkles } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge, Button, cx, Dot, Modal, Segmented } from "@/components/ui";
import { revalidate, type Me } from "@/hooks/data";
import { api } from "@/lib/api";
import { relativeDayLabel } from "@/lib/format";
import { parseDraft, plusMinutes } from "@/lib/nlp";
import { fromDateKey, minutesBetween, toDateKey } from "@/lib/time";
import { CATEGORY_LABEL, type Category, type DraftItem } from "@/types";
import { EventFields, toEventInput, type ItemForm } from "./fields";

export type QuickAddPrefill = {
  text?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  target?: "event" | "task";
  category?: Category;
};

const EXAMPLES = ["Estudiar matemáticas mañana de 17:00 a 18:30", "Fútbol el viernes a las 19", "Tarea: terminar vídeo mañana"];

function baseForm(prefill: QuickAddPrefill | undefined, reminder: number | null | undefined): ItemForm {
  return {
    title: "",
    date: prefill?.date ?? toDateKey(new Date()),
    startTime: prefill?.startTime ?? "",
    endTime: prefill?.endTime ?? (prefill?.startTime ? plusMinutes(prefill.startTime, 60) : ""),
    allDay: false,
    description: "",
    location: "",
    calendarId: "",
    reminder: reminder === null ? "none" : reminder === undefined ? "default" : String(reminder),
    category: prefill?.category ?? "other",
    priority: "medium",
  };
}

export function QuickAddModal({ open, prefill, onClose, me }: { open: boolean; prefill?: QuickAddPrefill; onClose: () => void; me?: Me }) {
  const [text, setText] = useState(prefill?.text ?? "");
  const [overrides, setOverrides] = useState<Partial<ItemForm>>({});
  const [targetOverride, setTargetOverride] = useState<"event" | "task" | null>(null);
  const [aiDraft, setAiDraft] = useState<(DraftItem & { target: "event" | "task" }) | null>(null);
  const [showForm, setShowForm] = useState(Boolean(prefill?.date));
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  const calendarConnected = Boolean(me?.integrations.google.scopes.calendar);
  const aiAvailable = Boolean(me?.integrations.ai.configured && me?.settings.aiEnabled);
  const tz = me?.settings.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  const parsed = useMemo(() => (text.trim() ? parseDraft(text) : null), [text]);
  const draft = aiDraft ?? parsed?.draft;

  // Derived form: defaults ← parsed text ← manual edits (manual edits always win).
  const form: ItemForm = useMemo(() => {
    const base = baseForm(prefill, me?.settings.defaultReminderMin);
    if (draft) {
      if (draft.title) base.title = draft.title;
      if (draft.date) base.date = draft.date;
      if (draft.startTime) {
        base.startTime = draft.startTime;
        base.endTime = draft.endTime ?? plusMinutes(draft.startTime, 60);
      }
      if (draft.category !== "other" || !prefill?.category) base.category = draft.category;
    }
    return { ...base, ...overrides };
  }, [draft, overrides, prefill, me?.settings.defaultReminderMin]);

  const target = targetOverride ?? aiDraft?.target ?? prefill?.target ?? parsed?.target ?? "event";
  const set = <K extends keyof ItemForm>(k: K, v: ItemForm[K]) => setOverrides((o) => ({ ...o, [k]: v }));

  const canSave = form.title.trim().length > 0 && (target === "task" || (calendarConnected && form.date && (form.allDay || form.startTime)));

  async function interpretWithAI() {
    setAiLoading(true);
    try {
      const res = await api<DraftItem & { target: "event" | "task" }>("POST", "/api/ai/parse", { text });
      setAiDraft(res);
      setOverrides({});
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "La IA no pudo interpretar el texto");
    } finally {
      setAiLoading(false);
    }
  }

  async function save() {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      if (target === "event") {
        await api("POST", "/api/calendar/events", toEventInput(form, tz));
        toast.success("Evento creado en Google Calendar", { description: form.title });
      } else {
        const duration = form.startTime && form.endTime ? minutesBetween(`2000-01-01T${form.startTime}`, `2000-01-01T${form.endTime}`) : null;
        await api("POST", "/api/tasks", {
          title: form.title.trim(),
          description: form.description || null,
          dueDate: form.date || null,
          dueTime: form.date && form.startTime ? form.startTime : null,
          durationMin: duration && duration > 0 ? duration : null,
          priority: form.priority,
          category: form.category,
        });
        toast.success("Tarea creada", { description: form.title });
      }
      await revalidate("/api/agenda", "/api/tasks");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setSaving(false);
    }
  }

  const dateLabel = form.date ? relativeDayLabel(fromDateKey(form.date)) : "Sin fecha";
  const timeLabel = form.allDay ? "Todo el día" : form.startTime ? `${form.startTime}${form.endTime ? ` – ${form.endTime}` : ""}` : target === "task" ? "Sin hora" : "Falta la hora";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Agregar"
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} loading={saving} disabled={!canSave}>
            {target === "event" ? "Crear evento" : "Crear tarea"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <textarea
            autoFocus
            rows={2}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setAiDraft(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                save();
              }
            }}
            placeholder="Escribe algo como «Estudiar matemáticas mañana de 17:00 a 18:30»"
            className="w-full resize-none bg-transparent text-[17px] leading-snug tracking-[-0.01em] text-fg outline-none placeholder:text-fg-3 focus-visible:outline-none"
          />
          {!text && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {EXAMPLES.map((ex) => (
                <button key={ex} onClick={() => setText(ex)} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg">
                  {ex}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <Segmented
            size="sm"
            value={target}
            onChange={setTargetOverride}
            options={[
              { value: "event", label: "Evento" },
              { value: "task", label: "Tarea" },
            ]}
          />
          {aiAvailable && text.trim().length > 3 && (parsed?.confidence ?? 0) < 0.7 && !aiDraft && (
            <Button size="sm" variant="ghost" icon={<Sparkles className="size-3.5" />} onClick={interpretWithAI} loading={aiLoading}>
              Interpretar con IA
            </Button>
          )}
          {aiDraft && <Badge tone="accent">Interpretado con IA</Badge>}
        </div>

        {/* Preview */}
        <div className="rounded-2xl bg-surface-2/70 p-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-accent shadow-card">
              {target === "event" ? <CalendarPlus className="size-4" /> : <ListTodo className="size-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className={cx("truncate text-[15px] font-medium", !form.title && "text-fg-3")}>{form.title || "Sin título"}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-fg-2">
                <span>{dateLabel}</span>
                <span className={cx(target === "event" && !form.startTime && !form.allDay && "text-warn")}>{timeLabel}</span>
                <span className="inline-flex items-center gap-1.5">
                  <Dot category={form.category} />
                  {CATEGORY_LABEL[form.category]}
                </span>
              </div>
            </div>
            {parsed && parsed.confidence >= 0.7 && <CheckCircle2 className="size-4 shrink-0 text-pos" aria-label="Interpretado" />}
          </div>
          {target === "event" && (
            <p className="mt-3 border-t border-line pt-3 text-xs text-fg-3">
              {calendarConnected ? (
                "Se creará en tu Google Calendar."
              ) : (
                <>
                  Google Calendar no está conectado.{" "}
                  <Link href="/ajustes?tab=integraciones" className="font-medium text-accent" onClick={onClose}>
                    Conectar
                  </Link>{" "}
                  o guárdalo como tarea.
                </>
              )}
            </p>
          )}
        </div>

        <button onClick={() => setShowForm((s) => !s)} className="flex items-center gap-1 text-[13px] font-medium text-fg-2 hover:text-fg">
          <ChevronDown className={cx("size-4 transition-transform", showForm && "rotate-180")} />
          {showForm ? "Ocultar detalles" : "Editar detalles"}
        </button>
        {showForm && <EventFields form={form} set={set} mode={target} calendarsEnabled={calendarConnected} />}
      </div>
    </Modal>
  );
}

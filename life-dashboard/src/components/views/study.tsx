"use client";

import { CalendarPlus, GraduationCap, MoreHorizontal, Plus, Timer } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useUI } from "@/components/shell/ui-context";
import { Badge, Button, Card, cx, Empty, ErrorNote, Field, IconButton, Input, Modal, PageHeader, Progress, Select, SkeletonList, Stat, Textarea } from "@/components/ui";
import { TaskRow, WeekBars } from "@/components/widgets";
import { addDays, dayRange, revalidate, useAgenda, useSessions, useSubjects, useTasks, weekRange } from "@/hooks/data";
import { useNow } from "@/hooks/use-now";
import { api } from "@/lib/api";
import { cap, fmtTime, relativeDayLabel } from "@/lib/format";
import { combineLocal, formatDuration, formatHours, fromDateKey, toDateKey, toTimeKey } from "@/lib/time";
import type { StudySession, Subject } from "@/types";

const SUBJECT_COLORS = ["#7079e0", "#3c9f76", "#d39a3a", "#a37ad6", "#3b95b5", "#d0685a", "#8a8a93"];
const DAY_NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export function StudyView() {
  const now = useNow();
  const ui = useUI();
  const [weekFrom, weekTo] = weekRange(now);
  const subjects = useSubjects();
  const week = useSessions(weekFrom, weekTo);
  const recent = useSessions(addDays(dayRange(now)[0], -30), addDays(dayRange(now)[0], 1));
  const upcoming = useAgenda(now, addDays(dayRange(now)[0], 15));
  const tasks = useTasks();
  const [subjectModal, setSubjectModal] = useState<Subject | "new" | null>(null);
  const [sessionModal, setSessionModal] = useState<{ subjectId?: string } | null>(null);

  const list = useMemo(() => (subjects.data?.subjects ?? []).filter((s) => !s.archived), [subjects.data]);
  const byId = useMemo(() => new Map((subjects.data?.subjects ?? []).map((s) => [s.id, s])), [subjects.data]);
  const perDay = useMemo(() => {
    const d = [0, 0, 0, 0, 0, 0, 0];
    for (const s of week.data?.sessions ?? []) if (s.status === "done") d[(new Date(s.startedAt).getDay() + 6) % 7] += s.durationMin;
    return d;
  }, [week.data]);
  const todayIdx = (now.getDay() + 6) % 7;
  const todayKey = toDateKey(now);
  const nextExam = list.filter((s) => s.examDate && s.examDate >= todayKey).sort((a, b) => a.examDate!.localeCompare(b.examDate!))[0];
  const planned = (upcoming.data?.items ?? []).filter((i) => i.kind === "study" && i.status !== "done" && !i.allDay);
  const academicTasks = (tasks.data?.tasks ?? []).filter((t) => t.category === "study" && !t.completed);
  const logged = (recent.data?.sessions ?? []).filter((s) => s.status === "done").slice(0, 8);
  const daysTo = (d: string) => Math.round((fromDateKey(d).getTime() - fromDateKey(todayKey).getTime()) / 86_400_000);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Estudio"
        action={
          <>
            <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setSubjectModal("new")}>
              Materia
            </Button>
            <Button variant="primary" size="sm" icon={<Timer className="size-3.5" />} onClick={() => setSessionModal({})}>
              Registrar sesión
            </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Estudio esta semana" className="lg:col-span-2">
          <div className="mb-5 grid grid-cols-3 gap-4">
            <Stat label="Hoy" value={formatHours(perDay[todayIdx])} />
            <Stat label="Esta semana" value={formatHours(perDay.reduce((a, b) => a + b, 0))} />
            <Stat label="Planificadas" value={planned.length} sub={planned.some((i) => i.demo) ? "incluye ejemplos" : "próximos 14 días"} />
          </div>
          <div className="grid gap-6 sm:grid-cols-[1fr_180px]">
            <WeekBars values={perDay} todayIndex={todayIdx} format={formatHours} color="var(--cat-study)" />
            <ul className="space-y-1 text-[13px]">
              {DAY_NAMES.map((d, i) => (
                <li key={d} className={cx("tabular flex justify-between", i === todayIdx ? "font-medium text-fg" : "text-fg-2")}>
                  <span>{d}</span>
                  <span>{formatHours(perDay[i])}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        <Card title="Próximo examen">
          {nextExam ? (
            <div>
              <p className="text-xl font-semibold tracking-[-0.02em]">{nextExam.name}</p>
              <p className="mt-1 text-sm text-fg-2">
                {cap(fromDateKey(nextExam.examDate!).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }))} ·{" "}
                <span className={cx(daysTo(nextExam.examDate!) <= 3 && "font-medium text-warn")}>
                  {daysTo(nextExam.examDate!) === 0 ? "hoy" : `en ${daysTo(nextExam.examDate!)} días`}
                </span>
              </p>
              {nextExam.targetMinutes ? (
                <div className="mt-5">
                  <div className="mb-1.5 flex justify-between text-[13px]">
                    <span className="text-fg-2">
                      {formatHours(nextExam.doneMinutes)} de {formatHours(nextExam.targetMinutes)}
                    </span>
                    <span className="tabular font-medium">{Math.min(100, Math.round((nextExam.doneMinutes / nextExam.targetMinutes) * 100))} %</span>
                  </div>
                  <Progress value={(nextExam.doneMinutes / nextExam.targetMinutes) * 100} color={nextExam.color ?? "var(--cat-study)"} />
                </div>
              ) : null}
            </div>
          ) : (
            <Empty icon={<GraduationCap className="size-4" />} title="Sin exámenes">
              Añade una materia con fecha de examen.
            </Empty>
          )}
        </Card>
      </div>

      <section>
        <h2 className="mb-3 mt-2 text-[13px] font-semibold">Materias</h2>
        {subjects.error ? (
          <ErrorNote message="No se pudieron cargar las materias." onRetry={() => subjects.mutate()} />
        ) : subjects.isLoading ? (
          <SkeletonList rows={2} />
        ) : list.length === 0 ? (
          <Card>
            <Empty icon={<GraduationCap className="size-4" />} title="Aún no hay materias" action={<Button size="sm" onClick={() => setSubjectModal("new")}>Crear materia</Button>}>
              Ejemplo: Matemáticas · examen 4 de octubre · objetivo 8 horas.
            </Empty>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((s) => {
              const pct = s.targetMinutes ? (s.doneMinutes / s.targetMinutes) * 100 : null;
              return (
                <Card key={s.id} className="flex flex-col" bodyClassName="flex flex-1 flex-col">
                  <div className="flex items-start gap-2">
                    <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: s.color ?? "var(--cat-study)" }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{s.name}</p>
                      <p className="mt-0.5 text-xs text-fg-3">
                        {s.examDate ? `Examen: ${fromDateKey(s.examDate).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}` : "Sin examen"}
                        {s.examDate && s.examDate >= todayKey ? ` · ${daysTo(s.examDate) === 0 ? "hoy" : `${daysTo(s.examDate)} d`}` : ""}
                      </p>
                    </div>
                    <IconButton label="Editar materia" onClick={() => setSubjectModal(s)}>
                      <MoreHorizontal className="size-4" />
                    </IconButton>
                  </div>
                  {s.goal && <p className="mt-3 line-clamp-2 text-[13px] text-fg-2">{s.goal}</p>}
                  <div className="mt-auto pt-4">
                    <div className="mb-1.5 flex justify-between text-xs">
                      <span className="text-fg-2">
                        Completado: <b className="font-medium text-fg">{formatHours(s.doneMinutes)}</b>
                        {s.targetMinutes ? ` / ${formatHours(s.targetMinutes)}` : ""}
                      </span>
                      {pct !== null && <span className="tabular text-fg-3">{Math.min(100, Math.round(pct))} %</span>}
                    </div>
                    {pct !== null && <Progress value={pct} color={s.color ?? "var(--cat-study)"} />}
                    <div className="mt-4 flex gap-2">
                      <Button size="sm" className="flex-1" onClick={() => setSessionModal({ subjectId: s.id })}>
                        Registrar
                      </Button>
                      <Button size="sm" variant="ghost" icon={<CalendarPlus className="size-3.5" />} onClick={() => ui.openAdd({ text: `Estudiar ${s.name} `, category: "study", target: "event" })}>
                        Planificar
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <Card title="Sesiones planificadas" subtitle="Desde tu calendario">
          {upcoming.isLoading ? (
            <SkeletonList rows={3} />
          ) : planned.length === 0 ? (
            <p className="py-3 text-[13px] text-fg-3">Nada planificado. Usa «Planificar» en una materia.</p>
          ) : (
            <div className="-mx-2">
              {planned.slice(0, 8).map((i) => (
                <button key={i.id} onClick={() => ui.openItem(i)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-surface-2/70">
                  <span className="w-20 shrink-0 text-xs text-fg-3">{relativeDayLabel(new Date(i.start), now)}</span>
                  <span className="tabular w-11 shrink-0 text-[13px] text-fg-2">{fmtTime(i.start)}</span>
                  <span className="truncate text-[13.5px]">{i.title}</span>
                  {i.demo && <Badge tone="demo">Ejemplo</Badge>}
                </button>
              ))}
            </div>
          )}
        </Card>
        <Card title="Sesiones registradas" subtitle="Últimos 30 días">
          {recent.isLoading ? (
            <SkeletonList rows={3} />
          ) : logged.length === 0 ? (
            <p className="py-3 text-[13px] text-fg-3">Todavía no has registrado sesiones.</p>
          ) : (
            <div className="-mx-2">
              {logged.map((s) => (
                <SessionRow key={s.id} session={s} subject={s.subjectId ? byId.get(s.subjectId) : undefined} />
              ))}
            </div>
          )}
        </Card>
        <Card title="Tareas académicas">
          {academicTasks.length === 0 ? (
            <p className="py-3 text-[13px] text-fg-3">Sin tareas de estudio pendientes.</p>
          ) : (
            <div className="-mx-2">
              {academicTasks.slice(0, 8).map((t) => (
                <TaskRow key={t.id} task={t} />
              ))}
            </div>
          )}
          <button onClick={() => ui.openTask("new", { category: "study" })} className="mt-1 text-[13px] font-medium text-fg-3 hover:text-accent">
            + Tarea de estudio
          </button>
        </Card>
      </div>

      {subjectModal && <SubjectModal subject={subjectModal === "new" ? null : subjectModal} onClose={() => setSubjectModal(null)} />}
      {sessionModal && <SessionModal subjects={list} defaultSubjectId={sessionModal.subjectId} onClose={() => setSessionModal(null)} />}
    </div>
  );
}

function SessionRow({ session, subject }: { session: StudySession; subject?: Subject }) {
  async function remove() {
    if (!confirm("¿Eliminar esta sesión?")) return;
    await api("DELETE", `/api/study/sessions/${session.id}`).catch(() => toast.error("No se pudo eliminar"));
    await revalidate("/api/study", "/api/agenda");
  }
  return (
    <div className="group flex items-center gap-3 rounded-lg px-2 py-1.5">
      <span className="size-2 shrink-0 rounded-full" style={{ background: subject?.color ?? "var(--cat-study)" }} />
      <span className="min-w-0 flex-1 truncate text-[13.5px]">{subject?.name ?? "Sin materia"}</span>
      <span className="text-xs text-fg-3">{relativeDayLabel(new Date(session.startedAt))}</span>
      <span className="tabular w-14 text-right text-[13px] font-medium">{formatDuration(session.durationMin)}</span>
      <button onClick={remove} className="text-xs text-fg-3 opacity-0 transition-opacity hover:text-neg group-hover:opacity-100" aria-label="Eliminar sesión">
        ×
      </button>
    </div>
  );
}

function SubjectModal({ subject, onClose }: { subject: Subject | null; onClose: () => void }) {
  const [name, setName] = useState(subject?.name ?? "");
  const [color, setColor] = useState(subject?.color ?? SUBJECT_COLORS[0]);
  const [goal, setGoal] = useState(subject?.goal ?? "");
  const [examDate, setExamDate] = useState(subject?.examDate ?? "");
  const [targetHours, setTargetHours] = useState(subject?.targetMinutes ? String(subject.targetMinutes / 60) : "");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const body = {
      name: name.trim(),
      color,
      goal: goal.trim() || null,
      examDate: examDate || null,
      targetMinutes: targetHours ? Math.round(Number(targetHours.replace(",", ".")) * 60) : null,
    };
    try {
      await (subject ? api("PATCH", `/api/study/subjects/${subject.id}`, body) : api("POST", "/api/study/subjects", body));
      await revalidate("/api/study");
      toast.success(subject ? "Materia guardada" : "Materia creada");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
      setBusy(false);
    }
  }

  async function archive() {
    if (!subject || !confirm(`¿Archivar ${subject.name}? Sus sesiones se conservan.`)) return;
    await api("PATCH", `/api/study/subjects/${subject.id}`, { archived: true });
    await revalidate("/api/study");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={subject ? "Editar materia" : "Nueva materia"}
      footer={
        <>
          {subject && (
            <Button variant="ghost" onClick={archive} className="mr-auto">
              Archivar
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} loading={busy} disabled={!name.trim()}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Materia" className="col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Matemáticas" maxLength={80} />
        </Field>
        <Field label="Fecha de examen">
          <Input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
        </Field>
        <Field label="Horas objetivo">
          <Input inputMode="decimal" value={targetHours} onChange={(e) => setTargetHours(e.target.value)} placeholder="8" />
        </Field>
        <Field label="Objetivo" className="col-span-2">
          <Textarea rows={2} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ej. Sacar un 8 en el examen de funciones" maxLength={300} />
        </Field>
        <div className="col-span-2">
          <span className="mb-1.5 block text-xs font-medium text-fg-2">Color</span>
          <div className="flex gap-2">
            {SUBJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                onClick={() => setColor(c)}
                className={cx("size-7 rounded-full transition-transform", color === c && "scale-110 ring-2 ring-fg ring-offset-2 ring-offset-surface")}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function SessionModal({ subjects, defaultSubjectId, onClose }: { subjects: Subject[]; defaultSubjectId?: string; onClose: () => void }) {
  const now = new Date();
  const [subjectId, setSubjectId] = useState(defaultSubjectId ?? subjects[0]?.id ?? "");
  const [date, setDate] = useState(toDateKey(now));
  const [start, setStart] = useState(toTimeKey(new Date(now.getTime() - 60 * 60000)));
  const [minutes, setMinutes] = useState("60");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const planned = combineLocal(date, start) > now;

  async function save() {
    setBusy(true);
    try {
      await api("POST", "/api/study/sessions", {
        subjectId: subjectId || null,
        startedAt: combineLocal(date, start).toISOString(),
        durationMin: Math.max(1, Math.round(Number(minutes))),
        status: planned ? "planned" : "done",
        notes: notes.trim() || null,
      });
      await revalidate("/api/study", "/api/agenda");
      toast.success(planned ? "Sesión planificada" : "Sesión registrada");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Registrar sesión de estudio"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} loading={busy} disabled={!Number(minutes)}>
            {planned ? "Planificar" : "Registrar"}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Materia" className="col-span-2">
          <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Sin materia</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Fecha">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Hora de inicio">
          <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Duración (minutos)" className="col-span-2">
          <div className="flex gap-2">
            <Input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} className="w-24" />
            {[30, 45, 60, 90, 120].map((m) => (
              <button key={m} type="button" onClick={() => setMinutes(String(m))} className={cx("h-10 flex-1 rounded-xl text-xs", minutes === String(m) ? "bg-accent-soft font-medium text-accent" : "bg-surface-2 text-fg-2")}>
                {formatDuration(m)}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Notas" className="col-span-2">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional" maxLength={2000} />
        </Field>
      </div>
    </Modal>
  );
}

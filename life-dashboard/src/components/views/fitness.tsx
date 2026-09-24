"use client";

import { Activity, Dumbbell, HeartPulse, Plus, RefreshCw, Watch } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useUI } from "@/components/shell/ui-context";
import { Badge, Button, Card, cx, Empty, ErrorNote, Field, Input, Modal, PageHeader, Skeleton, SkeletonList, Stat, Textarea } from "@/components/ui";
import { WeekBars } from "@/components/widgets";
import { addDays, dayRange, revalidate, useAgenda, useFitness, useMe, useWorkouts, weekRange, type Me } from "@/hooks/data";
import { useNow } from "@/hooks/use-now";
import { api } from "@/lib/api";
import { fmtNumber, fmtTime, relativeDayLabel } from "@/lib/format";
import { combineLocal, formatDuration, formatHours, fromDateKey, toDateKey, toTimeKey } from "@/lib/time";
import { WORKOUT_LABEL, WORKOUT_TYPES, type Workout, type WorkoutType } from "@/types";

export function FitnessView() {
  const { data: me } = useMe();
  const [modal, setModal] = useState<Workout | "new" | null>(null);
  return (
    <div className="space-y-8">
      <PageHeader
        title="Fitness"
        action={
          <Button variant="primary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => setModal("new")}>
            Registrar entrenamiento
          </Button>
        }
      />
      <DeviceSection me={me} />
      <WorkoutsSection onEdit={setModal} />
      {modal && <WorkoutModal workout={modal === "new" ? null : modal} onClose={() => setModal(null)} />}
    </div>
  );
}

/* ── Device data (Google Health API) ───────────────────────────────────── */

function DeviceSection({ me }: { me?: Me }) {
  const connected = Boolean(me?.integrations.google.scopes.health);
  const { data, error, isLoading, mutate } = useFitness();
  const [refreshing, setRefreshing] = useState(false);

  if (!me) return <Skeleton className="h-48 rounded-2xl" />;
  if (!connected) return <ConnectFitbit me={me} />;

  async function refresh() {
    setRefreshing(true);
    await api("POST", "/api/calendar/sync").catch(() => undefined);
    await mutate();
    setRefreshing(false);
  }

  const week = data?.week ?? [];
  const labels = week.map((d) => fromDateKey(d.date).toLocaleDateString("es-ES", { weekday: "narrow" }).toUpperCase());

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-[13px] font-semibold">
          <Watch className="size-4 text-fg-3" /> Fitbit · Google Health
        </h2>
        <div className="flex items-center gap-2 text-xs text-fg-3">
          {data?.fetchedAt && <span>Actualizado {fmtTime(data.fetchedAt)}</span>}
          <Button size="sm" variant="ghost" icon={<RefreshCw className={cx("size-3.5", refreshing && "animate-spin")} />} onClick={refresh}>
            Actualizar
          </Button>
        </div>
      </div>
      {error || data?.status === "error" ? (
        <ErrorNote message={data?.error ?? "No se pudieron leer los datos de Google Health."} onRetry={() => mutate()} />
      ) : isLoading || !data ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-5 rounded-2xl bg-surface p-5 shadow-card sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Pasos hoy" value={fmtNumber(data.today?.steps)} />
            <Stat label="Distancia" value={data.today?.distanceKm != null ? `${fmtNumber(data.today.distanceKm, 1)} km` : "—"} />
            <Stat label="Calorías" value={data.today?.caloriesKcal != null ? `${fmtNumber(data.today.caloriesKcal)} kcal` : "—"} />
            <Stat label="Min. zona activa" value={fmtNumber(data.today?.activeZoneMinutes)} />
            <Stat label="FC en reposo" value={data.restingHeartRate ? `${data.restingHeartRate} ppm` : "—"} />
            <Stat label="Sueño" value={data.sleep ? formatHours(data.sleep.minutesAsleep) : "—"} sub={data.sleep ? `${fmtTime(data.sleep.start)} – ${fmtTime(data.sleep.end)}` : undefined} />
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <Card title="Pasos · últimos 7 días">
              {week.length ? (
                <WeekBars values={week.map((d) => d.steps ?? 0)} todayIndex={week.length - 1} labels={labels} format={(v) => fmtNumber(v)} color="var(--cat-fitness)" />
              ) : (
                <p className="text-[13px] text-fg-3">Sin datos.</p>
              )}
            </Card>
            <Card title="Actividades del dispositivo">
              {data.exercises.length === 0 ? (
                <p className="py-2 text-[13px] text-fg-3">No hay actividades registradas por el reloj esta semana.</p>
              ) : (
                <div className="space-y-2">
                  {data.exercises.map((e) => (
                    <div key={e.id} className="flex items-center gap-3 text-[13.5px]">
                      <Activity className="size-4 text-[var(--cat-fitness)]" />
                      <span className="flex-1 truncate">{e.name}</span>
                      <span className="text-xs text-fg-3">{relativeDayLabel(new Date(e.start))}</span>
                      <span className="tabular w-16 text-right text-fg-2">{formatDuration(e.durationMin)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
          {data.unavailable.length > 0 && (
            <p className="text-xs text-fg-3">
              Sin acceso o sin datos para: {data.unavailable.join(", ")}. Puede que no concedieras ese permiso o que tu dispositivo no lo registre.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function ConnectFitbit({ me }: { me: Me }) {
  const configured = me.integrations.google.configured;
  const connected = me.integrations.google.connected;
  return (
    <Card>
      <div className="grid gap-8 md:grid-cols-[1fr_1.2fr]">
        <div>
          <div className="mb-4 flex size-11 items-center justify-center rounded-2xl bg-surface-2">
            <HeartPulse className="size-5 text-[var(--cat-fitness)]" />
          </div>
          <h2 className="text-xl font-semibold tracking-[-0.02em]">Conectar Fitbit</h2>
          <p className="mt-2 text-sm leading-relaxed text-fg-2">
            Pasos, distancia, calorías, frecuencia cardíaca, sueño y actividades de tu Fitbit mediante la <b className="font-medium text-fg">Google Health API</b>, la integración oficial que sustituye a la antigua Fitbit Web API (retirada en septiembre de 2026).
          </p>
          <p className="mt-2 text-sm leading-relaxed text-fg-2">Solo lectura. Los datos no se guardan en la base de datos ni se envían a ninguna IA. No se muestran datos inventados.</p>
          <div className="mt-5">
            {configured ? (
              <a href="/api/auth/google/start?intent=connect&features=calendar,health&returnTo=/fitness">
                <Button variant="primary" icon={<Watch className="size-4" />}>
                  {connected ? "Dar permiso de Fitbit" : "Conectar Fitbit"}
                </Button>
              </a>
            ) : (
              <Badge tone="warn">Primero configura Google OAuth (ver README)</Badge>
            )}
          </div>
        </div>
        <ol className="space-y-3 text-[13px] leading-relaxed text-fg-2">
          <li className="rounded-xl bg-surface-2/60 p-3">
            <b className="font-medium text-fg">1. Cuenta de Google.</b> Tu Fitbit debe estar vinculado a una cuenta de Google (las cuentas Fitbit antiguas no tienen acceso a la Google Health API).
          </li>
          <li className="rounded-xl bg-surface-2/60 p-3">
            <b className="font-medium text-fg">2. Google Cloud.</b> En el mismo proyecto de OAuth, activa «Google Health API» y añade los scopes <code className="text-[12px]">googlehealth.activity_and_fitness.readonly</code>, <code className="text-[12px]">googlehealth.health_metrics_and_measurements.readonly</code> y <code className="text-[12px]">googlehealth.sleep.readonly</code> a la pantalla de consentimiento.
          </li>
          <li className="rounded-xl bg-surface-2/60 p-3">
            <b className="font-medium text-fg">3. Scopes restringidos.</b> Google los clasifica como «restricted». Para uso personal funciona con tu cuenta como usuario de prueba; verás el aviso de «app no verificada».
          </li>
          <li className="rounded-xl bg-surface-2/60 p-3">
            <b className="font-medium text-fg">4. Conectar.</b> Pulsa el botón y acepta los permisos de salud. Puedes desconectarlo cuando quieras en Configuración → Privacidad.
          </li>
        </ol>
      </div>
    </Card>
  );
}

/* ── Manual workouts ───────────────────────────────────────────────────── */

function WorkoutsSection({ onEdit }: { onEdit: (w: Workout) => void }) {
  const now = useNow();
  const ui = useUI();
  const [from, to] = weekRange(now);
  const week = useWorkouts(from, to);
  const recent = useWorkouts(addDays(from, -28), to);
  const planned = useAgenda(now, addDays(dayRange(now)[0], 8));

  const done = useMemo(() => (week.data?.workouts ?? []).filter((w) => w.status === "done"), [week.data]);
  const minutes = done.reduce((a, w) => a + w.durationMin, 0);
  const byType = useMemo(() => {
    const m = new Map<WorkoutType, number>();
    for (const w of done) m.set(w.type, (m.get(w.type) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [done]);
  const plannedItems = (planned.data?.items ?? []).filter((i) => i.kind === "workout" && i.status !== "done").slice(0, 6);

  return (
    <section className="space-y-5">
      <h2 className="flex items-center gap-2 text-[13px] font-semibold">
        <Dumbbell className="size-4 text-fg-3" /> Entrenamientos
      </h2>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Esta semana">
          {week.isLoading ? (
            <SkeletonList rows={2} />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4">
                <Stat label="Sesiones" value={done.length} />
                <Stat label="Tiempo entrenando" value={formatHours(minutes)} />
              </div>
              <div className="mt-5 flex flex-wrap gap-1.5">
                {byType.length ? (
                  byType.map(([t, n]) => (
                    <Badge key={t}>
                      {WORKOUT_LABEL[t]} · {n}
                    </Badge>
                  ))
                ) : (
                  <span className="text-[13px] text-fg-3">Sin entrenamientos registrados esta semana.</span>
                )}
              </div>
            </>
          )}
        </Card>
        <Card title="Registro" className="lg:col-span-2">
          {recent.error ? (
            <ErrorNote message="No se pudieron cargar los entrenamientos." onRetry={() => recent.mutate()} />
          ) : recent.isLoading ? (
            <SkeletonList rows={3} />
          ) : !recent.data?.workouts.length ? (
            <Empty icon={<Dumbbell className="size-4" />} title="Sin entrenamientos todavía">
              Registra fútbol, gym o una carrera. Ej.: Gym · pecho + hombro · 17:00.
            </Empty>
          ) : (
            <div className="-mx-2">
              {recent.data.workouts.slice(0, 10).map((w) => (
                <button key={w.id} onClick={() => onEdit(w)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-2/70">
                  <span className="w-20 shrink-0 text-xs text-fg-3">{relativeDayLabel(new Date(w.startedAt), now)}</span>
                  <span className="min-w-0 flex-1 truncate text-[14px]">
                    <b className="font-medium">{WORKOUT_LABEL[w.type]}</b>
                    {w.title ? <span className="text-fg-2"> · {w.title}</span> : null}
                  </span>
                  {w.distanceKm ? <span className="tabular text-xs text-fg-3">{fmtNumber(w.distanceKm, 1)} km</span> : null}
                  <span className="tabular w-24 text-right text-[13px] text-fg-2">
                    {fmtTime(w.startedAt)} · {formatDuration(w.durationMin)}
                  </span>
                  {w.status === "planned" && <Badge>Planificado</Badge>}
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>
      {plannedItems.length > 0 && (
        <Card title="Próximos entrenamientos" subtitle="Desde tu calendario">
          <div className="-mx-2">
            {plannedItems.map((i) => (
              <button key={i.id} onClick={() => ui.openItem(i)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-surface-2/70">
                <span className="w-20 shrink-0 text-xs text-fg-3">{relativeDayLabel(new Date(i.start), now)}</span>
                <span className="tabular w-11 shrink-0 text-[13px] text-fg-2">{fmtTime(i.start)}</span>
                <span className="flex-1 truncate text-[13.5px]">{i.title}</span>
                {i.demo && <Badge tone="demo">Ejemplo</Badge>}
              </button>
            ))}
          </div>
        </Card>
      )}
      <p className="text-xs text-fg-3">
        ¿Tienes un entreno en el calendario? Ábrelo y pulsa «Marcar como hecho» para registrarlo aquí.{" "}
        <Link href="/calendario" className="text-accent">
          Ir al calendario
        </Link>
      </p>
    </section>
  );
}

function WorkoutModal({ workout, onClose }: { workout: Workout | null; onClose: () => void }) {
  const [initStart] = useState(() => (workout ? new Date(workout.startedAt) : new Date(Date.now() - 60 * 60000)));
  const [type, setType] = useState<WorkoutType>(workout?.type ?? "gym");
  const [title, setTitle] = useState(workout?.title ?? "");
  const [date, setDate] = useState(toDateKey(initStart));
  const [start, setStart] = useState(toTimeKey(initStart));
  const [minutes, setMinutes] = useState(String(workout?.durationMin ?? 60));
  const [distance, setDistance] = useState(workout?.distanceKm ? String(workout.distanceKm) : "");
  const [notes, setNotes] = useState(workout?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const startDate = combineLocal(date, start);

  async function save() {
    setBusy(true);
    const body = {
      type,
      title: title.trim() || null,
      startedAt: startDate.toISOString(),
      durationMin: Math.max(1, Number(minutes) || 1),
      distanceKm: distance ? Number(distance.replace(",", ".")) : null,
      notes: notes.trim() || null,
      status: startDate > new Date() ? "planned" : "done",
    };
    try {
      await (workout ? api("PATCH", `/api/workouts/${workout.id}`, body) : api("POST", "/api/workouts", body));
      await revalidate("/api/workouts", "/api/agenda");
      toast.success(workout ? "Entrenamiento guardado" : "Entrenamiento registrado");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
      setBusy(false);
    }
  }

  async function remove() {
    if (!workout || !confirm("¿Eliminar este entrenamiento?")) return;
    await api("DELETE", `/api/workouts/${workout.id}`);
    await revalidate("/api/workouts", "/api/agenda");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={workout ? "Entrenamiento" : "Registrar entrenamiento"}
      footer={
        <>
          {workout && (
            <Button variant="danger" onClick={remove} className="mr-auto">
              Eliminar
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 flex flex-wrap gap-1.5">
          {WORKOUT_TYPES.map((t) => (
            <button key={t} type="button" onClick={() => setType(t)} className={cx("h-8 rounded-full px-3 text-[13px]", type === t ? "bg-fg text-bg" : "bg-surface-2 text-fg-2")}>
              {WORKOUT_LABEL[t]}
            </button>
          ))}
        </div>
        <Field label="Detalle" className="col-span-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={type === "gym" ? "Pecho + hombro" : type === "football" ? "Entrenamiento" : "Opcional"} maxLength={120} />
        </Field>
        <Field label="Fecha">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Hora">
          <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Duración (min)">
          <Input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} />
        </Field>
        <Field label="Distancia (km)">
          <Input inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} placeholder="Opcional" />
        </Field>
        <Field label="Notas" className="col-span-2">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional" maxLength={2000} />
        </Field>
        {startDate > new Date() && <p className="col-span-2 text-xs text-fg-3">Es una fecha futura: se guardará como planificado.</p>}
      </div>
    </Modal>
  );
}


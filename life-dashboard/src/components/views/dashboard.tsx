"use client";

import { AlertTriangle, ArrowUpRight, Footprints } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { AgendaRow, CalendarSourceNote, groupByDay } from "@/components/agenda";
import { useUI } from "@/components/shell/ui-context";
import { Badge, Card, cx, Empty, ErrorNote, Skeleton, SkeletonList } from "@/components/ui";
import { ImportantCard, MetricsCard, PendingTasksCard, WeekBars } from "@/components/widgets";
import { addDays, dayRange, useAgenda, useFitness, useMe, usePortfolio, useSessions, useSubjects, useTasks, weekRange } from "@/hooks/data";
import { useNow } from "@/hooks/use-now";
import { fmtLongDate, fmtMoney, fmtNumber, fmtPct, fmtTime, greeting, relativeDayLabel } from "@/lib/format";
import { buildDaySummary } from "@/lib/summary";
import { formatHours, fromDateKey, toDateKey } from "@/lib/time";

export function DashboardView() {
  const now = useNow();
  const ui = useUI();
  const { data: me } = useMe();
  const [todayStart] = dayRange(now);
  const agenda = useAgenda(todayStart, addDays(todayStart, 7));
  const tasks = useTasks();
  const subjects = useSubjects();
  const portfolio = usePortfolio();

  const items = useMemo(() => agenda.data?.items ?? [], [agenda.data]);
  const todayKey = toDateKey(now);
  const todayItems = items.filter((i) => toDateKey(new Date(i.start)) === todayKey);
  const summary = useMemo(
    () => buildDaySummary(items, tasks.data?.tasks ?? [], subjects.data?.subjects ?? [], now),
    [items, tasks.data, subjects.data, now],
  );
  const upcoming = useMemo(
    () =>
      groupByDay(items.filter((i) => !i.allDay && i.source !== "task" && new Date(i.start) > now && i.status !== "done").slice(0, 9)),
    [items, now],
  );
  const loading = agenda.isLoading || tasks.isLoading;
  const demoToday = todayItems.some((i) => i.demo);
  const pf = portfolio.data;

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="mb-8 animate-in">
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] sm:text-[34px]">
          {greeting(now)}
          {me ? `, ${me.settings.name}` : ""}
        </h1>
        <p className="mt-1 text-[15px] text-fg-2">{fmtLongDate(now)}</p>
        <div className="mt-2 min-h-5 text-[15px] text-fg">{loading ? <Skeleton className="h-5 w-72" /> : summary.headline}</div>
      </header>

      {/* Summary + portfolio */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Resumen de hoy" className="lg:col-span-2" action={demoToday ? <Badge tone="demo">Incluye ejemplos</Badge> : undefined}>
          {loading ? (
            <SkeletonList rows={2} />
          ) : (
            <>
              <div className="grid grid-cols-3 gap-4 sm:grid-cols-5">
                <MiniStat value={summary.counts.events} label={summary.counts.events === 1 ? "evento" : "eventos"} />
                <MiniStat value={summary.counts.pendingTasks} label={summary.counts.pendingTasks === 1 ? "tarea pendiente" : "tareas pendientes"} />
                <MiniStat value={summary.counts.workouts} label={summary.counts.workouts === 1 ? "entreno" : "entrenos"} />
                <MiniStat value={summary.counts.study} label={summary.counts.study === 1 ? "sesión de estudio" : "sesiones de estudio"} />
                <div className="hidden sm:block">
                  <div className={cx("tabular text-[22px] font-semibold tracking-[-0.02em]", pf?.summary.dayChangePct != null && (pf.summary.dayChangePct >= 0 ? "text-pos" : "text-neg"))}>
                    {pf?.summary.dayChangePct != null ? fmtPct(pf.summary.dayChangePct, 1) : "—"}
                  </div>
                  <div className="mt-0.5 text-xs text-fg-3">portfolio hoy</div>
                </div>
              </div>
              <p className="mt-5 text-[15px] leading-relaxed text-fg">{summary.sentence}</p>
              {summary.alerts.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {summary.alerts.map((a) => (
                    <li key={a} className="flex items-center gap-2 text-[13px] text-warn">
                      <AlertTriangle className="size-3.5 shrink-0" /> {a}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Card>

        <Link href="/finanzas" className="group block">
          <Card
            title="Portfolio"
            action={<ArrowUpRight className="size-4 text-fg-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />}
            className="h-full transition-shadow group-hover:shadow-pop"
          >
            {portfolio.isLoading ? (
              <SkeletonList rows={2} />
            ) : portfolio.error ? (
              <ErrorNote message="No se pudo cargar el portfolio." />
            ) : !pf?.positions.length ? (
              <p className="text-[13px] leading-relaxed text-fg-3">Añade tus posiciones (AAPL, VWCE…) para ver su valor aquí.</p>
            ) : (
              <>
                <div className="tabular text-[28px] font-semibold tracking-[-0.03em]">{fmtMoney(pf.summary.totalValue, pf.baseCurrency)}</div>
                <div className="tabular mt-1 flex items-center gap-2 text-[13px]">
                  <span className={cx(pf.summary.dayChange != null && (pf.summary.dayChange >= 0 ? "text-pos" : "text-neg"))}>
                    {fmtMoney(pf.summary.dayChange, pf.baseCurrency, { sign: true })} ({fmtPct(pf.summary.dayChangePct)})
                  </span>
                  <span className="text-fg-3">hoy</span>
                </div>
                <div className="mt-4 space-y-1.5">
                  {pf.positions.slice(0, 3).map((p) => (
                    <div key={p.id} className="tabular flex items-center justify-between text-[13px]">
                      <span className="font-medium">{p.ticker}</span>
                      <span className={cx(p.quote ? (p.quote.changePct >= 0 ? "text-pos" : "text-neg") : "text-fg-3")}>
                        {p.quote ? fmtPct(p.quote.changePct) : "sin precio"}
                      </span>
                    </div>
                  ))}
                </div>
                {!pf.provider.configured && <p className="mt-3 text-xs text-fg-3">Precios sin configurar (falta la API key).</p>}
              </>
            )}
          </Card>
        </Link>
      </div>

      {/* Today + Next */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          title="Hoy"
          subtitle={todayItems.length ? `${todayItems.length} ${todayItems.length === 1 ? "elemento" : "elementos"}` : undefined}
          className="lg:col-span-2"
          action={
            <Link href="/hoy" className="text-xs font-medium text-accent hover:underline">
              Abrir
            </Link>
          }
        >
          <CalendarSourceNote calendar={agenda.data?.calendar} />
          {agenda.error ? (
            <ErrorNote message="No se pudo cargar la agenda." onRetry={() => agenda.mutate()} />
          ) : agenda.isLoading ? (
            <SkeletonList rows={4} />
          ) : todayItems.length === 0 ? (
            <Empty title="Nada para hoy" action={<button onClick={() => ui.openAdd({ date: todayKey })} className="text-[13px] font-medium text-accent">+ Agregar algo</button>}>
              Tu día está libre.
            </Empty>
          ) : (
            <div className="-mx-2">
              {todayItems.map((i) => (
                <AgendaRow key={i.id} item={i} now={now} />
              ))}
            </div>
          )}
        </Card>

        <Card title="Próximo">
          {agenda.isLoading ? (
            <SkeletonList rows={4} />
          ) : upcoming.length === 0 ? (
            <p className="py-4 text-[13px] text-fg-3">Nada más en los próximos días.</p>
          ) : (
            <div className="space-y-4">
              {upcoming.map(([day, list]) => (
                <div key={day}>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-3">{relativeDayLabel(fromDateKey(day), now)}</p>
                  <div className="-mx-2">
                    {list.map((i) => (
                      <button key={i.id} onClick={() => ui.openItem(i)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-surface-2/70">
                        <span className="tabular w-11 shrink-0 text-[13px] text-fg-2">{fmtTime(i.start)}</span>
                        <span className="size-1.5 shrink-0 rounded-full" style={{ background: `var(--cat-${i.category})` }} />
                        <span className="truncate text-[13.5px]">{i.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Tasks + Study + Important */}
      <div className="grid items-start gap-5 md:grid-cols-2 lg:grid-cols-3">
        <PendingTasksCard />
        <StudyWeekCard now={now} />
        <div className="space-y-5 md:col-span-2 lg:col-span-1">
          <FitnessMini connected={Boolean(me?.integrations.google.scopes.health)} />
          <ImportantCard me={me} limit={4} />
        </div>
      </div>

      <MetricsCard now={now} />
    </div>
  );
}

function MiniStat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div className="tabular text-[22px] font-semibold tracking-[-0.02em]">{value}</div>
      <div className="mt-0.5 text-xs text-fg-3">{label}</div>
    </div>
  );
}

export function StudyWeekCard({ now }: { now: Date }) {
  const [from, to] = weekRange(now);
  const { data, isLoading } = useSessions(from, to);
  const subjects = useSubjects();
  const perDay = useMemo(() => {
    const days = [0, 0, 0, 0, 0, 0, 0];
    for (const s of data?.sessions ?? []) {
      if (s.status !== "done") continue;
      days[(new Date(s.startedAt).getDay() + 6) % 7] += s.durationMin;
    }
    return days;
  }, [data]);
  const todayIdx = (now.getDay() + 6) % 7;
  const total = perDay.reduce((a, b) => a + b, 0);
  const todayKey = toDateKey(now);
  const nextExam = (subjects.data?.subjects ?? []).filter((s) => s.examDate && s.examDate >= todayKey && !s.archived).sort((a, b) => a.examDate!.localeCompare(b.examDate!))[0];

  return (
    <Card
      title="Estudio esta semana"
      action={
        <Link href="/estudio" className="text-xs font-medium text-accent hover:underline">
          Estudio
        </Link>
      }
    >
      {isLoading ? (
        <Skeleton className="h-36" />
      ) : (
        <>
          <div className="mb-4 flex items-baseline gap-4">
            <div>
              <span className="tabular text-[22px] font-semibold tracking-[-0.02em]">{formatHours(total)}</span>
              <span className="ml-1.5 text-xs text-fg-3">semana</span>
            </div>
            <div>
              <span className="tabular text-[15px] font-medium">{formatHours(perDay[todayIdx])}</span>
              <span className="ml-1.5 text-xs text-fg-3">hoy</span>
            </div>
          </div>
          <WeekBars values={perDay} todayIndex={todayIdx} format={formatHours} color="var(--cat-study)" />
          <p className="mt-4 border-t border-line pt-3 text-[13px] text-fg-2">
            {nextExam ? (
              <>
                Próximo examen: <b className="font-medium text-fg">{nextExam.name}</b> · {relativeDayLabel(fromDateKey(nextExam.examDate!), now)}
              </>
            ) : (
              <span className="text-fg-3">Sin exámenes próximos.</span>
            )}
          </p>
        </>
      )}
    </Card>
  );
}

function FitnessMini({ connected }: { connected: boolean }) {
  const { data } = useFitness();
  if (!connected) {
    return (
      <Link href="/fitness" className="flex items-center gap-3 rounded-2xl bg-surface px-5 py-4 shadow-card transition-shadow hover:shadow-pop">
        <Footprints className="size-4 text-fg-3" />
        <span className="flex-1 text-[13px] text-fg-2">Conecta Fitbit para ver pasos y sueño</span>
        <ArrowUpRight className="size-4 text-fg-3" />
      </Link>
    );
  }
  return (
    <Link href="/fitness" className="flex items-center gap-4 rounded-2xl bg-surface px-5 py-4 shadow-card transition-shadow hover:shadow-pop">
      <Footprints className="size-4 text-[var(--cat-fitness)]" />
      <div className="flex flex-1 gap-5 text-[13px]">
        <span>
          <b className="tabular font-semibold">{fmtNumber(data?.today?.steps)}</b> <span className="text-fg-3">pasos</span>
        </span>
        {data?.sleep && (
          <span>
            <b className="tabular font-semibold">{formatHours(data.sleep.minutesAsleep)}</b> <span className="text-fg-3">sueño</span>
          </span>
        )}
      </div>
      <ArrowUpRight className="size-4 text-fg-3" />
    </Link>
  );
}

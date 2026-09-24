"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, GripVertical, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useUI } from "@/components/shell/ui-context";
import { Button, Card, cx, Dot, Empty, ErrorNote, PageHeader, Segmented, SkeletonList } from "@/components/ui";
import { sortPending, TaskRow } from "@/components/widgets";
import { revalidate, useTasks } from "@/hooks/data";
import { api } from "@/lib/api";
import { parseDraft } from "@/lib/nlp";
import { toDateKey } from "@/lib/time";
import { CATEGORIES, CATEGORY_LABEL, type Category, type Task } from "@/types";

function SortableTask({ task }: { task: Task }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cx(isDragging && "relative z-10 rounded-xl bg-surface shadow-pop")}>
      <TaskRow
        task={task}
        dragHandle={
          <button
            {...attributes}
            {...listeners}
            aria-label="Arrastrar para reordenar"
            onClick={(e) => e.stopPropagation()}
            className="-ml-1 cursor-grab touch-none text-fg-3 opacity-40 transition-opacity hover:opacity-100 active:cursor-grabbing group-hover:opacity-100"
          >
            <GripVertical className="size-4" />
          </button>
        }
      />
    </div>
  );
}

export function TasksView() {
  const ui = useUI();
  const { data, error, isLoading, mutate } = useTasks();
  const [mode, setMode] = useState<"date" | "manual">("date");
  const [category, setCategory] = useState<Category | "all">("all");
  const [showDone, setShowDone] = useState(false);
  const [quick, setQuick] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const all = useMemo(() => (data?.tasks ?? []).filter((t) => category === "all" || t.category === category), [data, category]);
  const pendingManual = useMemo(() => all.filter((t) => !t.completed).sort((a, b) => a.sortOrder - b.sortOrder), [all]);
  const done = useMemo(() => all.filter((t) => t.completed).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")), [all]);
  const today = toDateKey(new Date());
  const groups = useMemo(() => {
    const pending = sortPending(all);
    return [
      { key: "overdue", label: "Vencidas", list: pending.filter((t) => t.dueDate && t.dueDate < today) },
      { key: "today", label: "Hoy", list: pending.filter((t) => t.dueDate === today) },
      { key: "next", label: "Próximas", list: pending.filter((t) => t.dueDate && t.dueDate > today) },
      { key: "nodate", label: "Sin fecha", list: pending.filter((t) => !t.dueDate) },
    ].filter((g) => g.list.length);
  }, [all, today]);

  async function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id || !data) return;
    const ids = pendingManual.map((t) => t.id);
    const next = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    const order = new Map(next.map((id, i) => [id, i]));
    mutate({ tasks: data.tasks.map((t) => (order.has(t.id) ? { ...t, sortOrder: order.get(t.id)! } : t)) }, false);
    try {
      await api("POST", "/api/tasks/reorder", { ids: next });
    } catch {
      toast.error("No se pudo guardar el orden");
      mutate();
    }
  }

  async function quickAdd(e: React.FormEvent) {
    e.preventDefault();
    const text = quick.trim();
    if (!text) return;
    const { draft } = parseDraft(text);
    setQuick("");
    try {
      await api("POST", "/api/tasks", {
        title: draft.title || text,
        dueDate: draft.date,
        dueTime: draft.date ? draft.startTime : null,
        category: category !== "all" ? category : draft.category,
      });
      await revalidate("/api/tasks", "/api/agenda");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear");
      setQuick(text);
    }
  }

  const pendingCount = all.filter((t) => !t.completed).length;

  return (
    <div>
      <PageHeader
        title="Tareas"
        subtitle={data ? `${pendingCount} pendientes` : undefined}
        action={
          <Button variant="primary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => ui.openTask("new", category !== "all" ? { category } : undefined)}>
            Nueva tarea
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1">
          {(["all", ...CATEGORIES] as const).map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={cx(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors",
                category === c ? "bg-fg text-bg" : "bg-surface-2/70 text-fg-2 hover:bg-surface-2",
              )}
            >
              {c !== "all" && <Dot category={c} className="size-1.5" />}
              {c === "all" ? "Todas" : CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        <Segmented
          size="sm"
          value={mode}
          onChange={setMode}
          options={[
            { value: "date", label: "Por fecha" },
            { value: "manual", label: "Mi orden" },
          ]}
        />
      </div>

      <Card bodyClassName="px-3 pb-3 sm:px-4">
        <form onSubmit={quickAdd} className="mb-2 flex items-center gap-3 rounded-xl px-2 py-1.5">
          <Plus className="size-4 shrink-0 text-fg-3" />
          <input
            value={quick}
            onChange={(e) => setQuick(e.target.value)}
            placeholder="Añadir tarea… (p. ej. «Estudiar examen mañana»)"
            aria-label="Añadir tarea rápida"
            className="h-9 flex-1 bg-transparent text-[14px] outline-none placeholder:text-fg-3"
          />
        </form>
        {error ? (
          <ErrorNote message="No se pudieron cargar las tareas." onRetry={() => mutate()} />
        ) : isLoading ? (
          <SkeletonList rows={5} />
        ) : pendingCount === 0 ? (
          <Empty title="Sin tareas pendientes">Escribe arriba para añadir una.</Empty>
        ) : mode === "manual" ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={pendingManual.map((t) => t.id)} strategy={verticalListSortingStrategy}>
              {pendingManual.map((t) => (
                <SortableTask key={t.id} task={t} />
              ))}
            </SortableContext>
          </DndContext>
        ) : (
          <div className="space-y-4">
            {groups.map((g) => (
              <div key={g.key}>
                <p className={cx("mb-1 px-2 text-[11px] font-semibold uppercase tracking-[0.06em]", g.key === "overdue" ? "text-neg" : "text-fg-3")}>
                  {g.label} · {g.list.length}
                </p>
                {g.list.map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </div>
            ))}
          </div>
        )}

        {done.length > 0 && (
          <div className="mt-4 border-t border-line pt-3">
            <button onClick={() => setShowDone((s) => !s)} className="flex items-center gap-1 px-2 text-[13px] font-medium text-fg-3 hover:text-fg-2">
              <ChevronDown className={cx("size-4 transition-transform", showDone && "rotate-180")} />
              Completadas ({done.length})
            </button>
            {showDone && (
              <div className="mt-1">
                {done.slice(0, 30).map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

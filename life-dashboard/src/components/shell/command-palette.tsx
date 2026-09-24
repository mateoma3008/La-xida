"use client";

import { Command } from "cmdk";
import { ArrowRight, CalendarPlus, ListTodo, Moon, Plus, RefreshCw, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { revalidate } from "@/hooks/data";
import { api } from "@/lib/api";
import { relativeDayLabel } from "@/lib/format";
import { parseCommand } from "@/lib/nlp";
import { fromDateKey } from "@/lib/time";
import { NAV_ITEMS } from "./nav";
import { useUI } from "./ui-context";

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<Palette onClose={onClose} />, document.body);
}

const itemCls =
  "flex h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm text-fg-2 data-[selected=true]:bg-surface-2 data-[selected=true]:text-fg";

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const ui = useUI();
  const [query, setQuery] = useState("");
  const parsed = useMemo(() => parseCommand(query), [query]);

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  async function quickCreateTask(title: string, date: string | null, time: string | null, category: string) {
    onClose();
    try {
      await api("POST", "/api/tasks", { title, dueDate: date, dueTime: date ? time : null, category });
      await revalidate("/api/tasks", "/api/agenda");
      toast.success("Tarea creada", { description: title });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo crear la tarea");
    }
  }

  const q = query.trim().toLowerCase();
  const navMatches = NAV_ITEMS.filter((n) => !q || n.label.toLowerCase().includes(q) || n.keywords.some((k) => k.includes(q)));

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command center">
      <div className="absolute inset-0 animate-in bg-black/25 backdrop-blur-[2px] dark:bg-black/50" onClick={onClose} />
      <Command
        shouldFilter={false}
        loop
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className="relative w-full max-w-xl animate-pop overflow-hidden rounded-3xl bg-surface shadow-pop"
      >
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search className="size-4 shrink-0 text-fg-3" />
          <Command.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Busca o escribe «Estudiar mañana a las 17»…"
            className="h-14 w-full bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-3"
          />
          <kbd className="hidden rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] text-fg-3 sm:block">esc</kbd>
        </div>
        <Command.List className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
          <Command.Empty className="px-3 py-6 text-center text-sm text-fg-3">No se encontró nada.</Command.Empty>

          {parsed.type === "create" && (
            <Command.Group heading="Crear" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-fg-3">
              <Command.Item
                value="create-event"
                className={itemCls}
                onSelect={() => {
                  onClose();
                  ui.openAdd({ text: query, target: "event" });
                }}
              >
                <CalendarPlus className="size-4 text-accent" />
                <span className="flex-1 truncate">
                  Evento: <b className="font-medium text-fg">{parsed.draft.title}</b>
                  <span className="text-fg-3">
                    {parsed.draft.date ? ` · ${relativeDayLabel(fromDateKey(parsed.draft.date))}` : ""}
                    {parsed.draft.startTime ? ` · ${parsed.draft.startTime}` : ""}
                  </span>
                </span>
                <ArrowRight className="size-3.5 text-fg-3" />
              </Command.Item>
              <Command.Item
                value="create-task"
                className={itemCls}
                onSelect={() => quickCreateTask(parsed.draft.title, parsed.draft.date, parsed.draft.startTime, parsed.draft.category)}
              >
                <ListTodo className="size-4 text-accent" />
                <span className="flex-1 truncate">
                  Tarea: <b className="font-medium text-fg">{parsed.draft.title}</b>
                  <span className="text-fg-3">{parsed.draft.date ? ` · ${relativeDayLabel(fromDateKey(parsed.draft.date))}` : ""}</span>
                </span>
                <span className="text-[11px] text-fg-3">al instante</span>
              </Command.Item>
            </Command.Group>
          )}

          {parsed.type === "navigate" && (
            <Command.Item value="nav-parsed" className={itemCls} onSelect={() => go(parsed.href)}>
              <ArrowRight className="size-4 text-accent" />
              <span className="flex-1">{parsed.label}</span>
            </Command.Item>
          )}

          <Command.Group heading="Acciones" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-fg-3">
            {(!q || "agregar evento tarea nuevo añadir".includes(q) || parsed.type === "action") && (
              <Command.Item
                value="add"
                className={itemCls}
                onSelect={() => {
                  onClose();
                  ui.openAdd();
                }}
              >
                <Plus className="size-4" /> <span className="flex-1">Agregar evento o tarea</span>
                <kbd className="text-[11px] text-fg-3">N</kbd>
              </Command.Item>
            )}
            {(!q || "sincronizar actualizar sync".includes(q)) && (
              <Command.Item
                value="sync"
                className={itemCls}
                onSelect={() => {
                  onClose();
                  ui.sync();
                }}
              >
                <RefreshCw className="size-4" /> <span className="flex-1">Sincronizar ahora</span>
              </Command.Item>
            )}
            {(!q || "tema oscuro claro modo".includes(q)) && (
              <Command.Item
                value="theme"
                className={itemCls}
                onSelect={() => {
                  onClose();
                  ui.toggleTheme();
                }}
              >
                <Moon className="size-4" /> <span className="flex-1">Cambiar tema claro / oscuro</span>
              </Command.Item>
            )}
          </Command.Group>

          {navMatches.length > 0 && (
            <Command.Group heading="Ir a" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-fg-3">
              {navMatches.map((n) => (
                <Command.Item key={n.href} value={`nav-${n.href}`} className={itemCls} onSelect={() => go(n.href)}>
                  <n.icon className="size-4" /> <span className="flex-1">{n.label}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
        </Command.List>
        <div className="flex items-center justify-between border-t border-line px-5 py-2.5 text-[11px] text-fg-3">
          <span>Prueba: «Qué tengo mañana», «Ver inversiones», «Fútbol el viernes a las 19»</span>
          <span className="hidden sm:inline">↵ para elegir</span>
        </div>
      </Command>
    </div>
  );
}

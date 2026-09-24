"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { EventModal } from "@/components/forms/event-modal";
import { QuickAddModal, type QuickAddPrefill } from "@/components/forms/quick-add";
import { TaskModal } from "@/components/forms/task-modal";
import { revalidate, useMe } from "@/hooks/data";
import { api } from "@/lib/api";
import type { AgendaItem, Task } from "@/types";
import { CommandPalette } from "./command-palette";

type UI = {
  openAdd: (prefill?: QuickAddPrefill) => void;
  openItem: (item: AgendaItem) => void;
  openTask: (task: Task | "new", defaults?: Partial<Task>) => void;
  openPalette: () => void;
  sync: () => Promise<void>;
  toggleTheme: () => void;
};

const Ctx = createContext<UI | null>(null);

export function useUI() {
  const ui = useContext(Ctx);
  if (!ui) throw new Error("useUI must be used inside <UIProvider>");
  return ui;
}

function applyTheme(theme: string) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem("ld-theme", theme);
  } catch {
    /* private mode */
  }
}

export function UIProvider({ children }: { children: ReactNode }) {
  const { data: me, mutate: mutateMe } = useMe();
  const [add, setAdd] = useState<{ open: boolean; prefill?: QuickAddPrefill }>({ open: false });
  const [item, setItem] = useState<AgendaItem | null>(null);
  const [task, setTask] = useState<{ task: Task | "new"; defaults?: Partial<Task> } | null>(null);
  const [palette, setPalette] = useState(false);

  const theme = me?.settings.theme ?? "system";
  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  const sync = useCallback(async () => {
    const id = toast.loading("Sincronizando…");
    try {
      await api("POST", "/api/calendar/sync");
      await revalidate("/api/");
      toast.success("Todo al día", { id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo sincronizar", { id });
    }
  }, []);

  const toggleTheme = useCallback(async () => {
    const isDark = document.documentElement.classList.contains("dark");
    const next = isDark ? "light" : "dark";
    applyTheme(next);
    if (me) mutateMe({ ...me, settings: { ...me.settings, theme: next } }, false);
    await api("PATCH", "/api/settings", { theme: next }).catch(() => undefined);
  }, [me, mutateMe]);

  const openItem = useCallback(async (it: AgendaItem) => {
    if (it.source === "task") {
      const res = await fetch("/api/tasks").then((r) => r.json());
      const t = (res.tasks as Task[]).find((x) => x.id === it.refId);
      if (t) setTask({ task: t });
      return;
    }
    setItem(it);
  }, []);

  // Global shortcuts: ⌘K / Ctrl+K → palette. "n" → quick add (when not typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
        return;
      }
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === "n" && !document.querySelector("[role=dialog]")) {
        e.preventDefault();
        setAdd({ open: true });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const value = useMemo<UI>(
    () => ({
      openAdd: (prefill) => setAdd({ open: true, prefill }),
      openItem,
      openTask: (t, defaults) => setTask({ task: t, defaults }),
      openPalette: () => setPalette(true),
      sync,
      toggleTheme,
    }),
    [openItem, sync, toggleTheme],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <QuickAddModal key={add.open ? "open" : "closed"} open={add.open} prefill={add.prefill} onClose={() => setAdd({ open: false })} me={me} />
      <EventModal item={item} onClose={() => setItem(null)} me={me} />
      <TaskModal key={task ? (task.task === "new" ? "new" : task.task.id) : "none"} state={task} onClose={() => setTask(null)} me={me} />
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </Ctx.Provider>
  );
}

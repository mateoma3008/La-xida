"use client";

import { LogOut, Menu, Moon, Plus, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { cx, IconButton, Modal } from "@/components/ui";
import { useMe } from "@/hooks/data";
import { api } from "@/lib/api";
import { MOBILE_PRIMARY, NAV_ITEMS } from "./nav";
import { useUI } from "./ui-context";

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative size-7 rounded-[9px] bg-fg">
        <div className="absolute inset-[7px] rounded-full border-2 border-bg" />
        <div className="absolute right-[5px] top-[5px] size-1.5 rounded-full bg-accent" />
      </div>
      <span className="text-[15px] font-semibold tracking-[-0.02em]">Life</span>
    </div>
  );
}

async function logout(router: ReturnType<typeof useRouter>) {
  await api("POST", "/api/auth/logout").catch(() => undefined);
  router.replace("/login");
  router.refresh();
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const ui = useUI();
  const { data: me } = useMe();
  const [more, setMore] = useState(false);
  const google = me?.integrations.google;

  return (
    <div className="min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[232px] flex-col px-4 py-5 lg:flex">
        <div className="px-2">
          <Logo />
        </div>
        <button
          onClick={() => ui.openAdd()}
          className="mt-6 flex h-10 items-center justify-center gap-1.5 rounded-full bg-accent text-sm font-medium text-accent-fg shadow-[0_4px_14px_-4px_var(--accent)] transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="size-4" strokeWidth={2.4} /> Agregar
        </button>
        <button
          onClick={ui.openPalette}
          className="mt-2 flex h-9 items-center gap-2 rounded-full px-3 text-[13px] text-fg-3 transition-colors hover:bg-surface-2 hover:text-fg-2"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">Buscar o escribir…</span>
          <kbd className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px]">⌘K</kbd>
        </button>
        <nav className="mt-4 flex-1 space-y-0.5" aria-label="Principal">
          {NAV_ITEMS.map((item) => {
            const active = isActive(path, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex h-9 items-center gap-3 rounded-full px-3 text-[13.5px] transition-colors",
                  active ? "bg-surface font-medium text-fg shadow-card" : "text-fg-2 hover:bg-surface-2/70 hover:text-fg",
                )}
              >
                <item.icon className={cx("size-[17px]", active ? "text-accent" : "text-fg-3")} strokeWidth={active ? 2.2 : 1.8} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-2 px-2">
          {me?.integrations.auth.open && <p className="rounded-xl bg-warn/10 px-3 py-2 text-[11px] leading-snug text-warn">Modo local sin contraseña. Configura APP_PASSWORD antes de publicar.</p>}
          <div className="flex items-center justify-between">
            <Link href="/ajustes?tab=integraciones" className="flex min-w-0 items-center gap-2 text-xs text-fg-3 hover:text-fg-2">
              <span className={cx("size-1.5 shrink-0 rounded-full", google?.status === "connected" ? "bg-pos" : google?.status === "error" ? "bg-neg" : "bg-fg-3")} />
              <span className="truncate">{google?.status === "connected" ? "Google conectado" : google?.status === "error" ? "Reconectar Google" : "Google sin conectar"}</span>
            </Link>
            <div className="flex">
              <IconButton label="Cambiar tema" onClick={ui.toggleTheme}>
                <Moon className="size-4" />
              </IconButton>
              {!me?.integrations.auth.open && (
                <IconButton label="Cerrar sesión" onClick={() => logout(router)}>
                  <LogOut className="size-4" />
                </IconButton>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/80 px-4 backdrop-blur-xl lg:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          <IconButton label="Buscar" onClick={ui.openPalette}>
            <Search className="size-[18px]" />
          </IconButton>
          <button onClick={() => ui.openAdd()} aria-label="Agregar" className="flex size-8 items-center justify-center rounded-full bg-accent text-accent-fg active:scale-95">
            <Plus className="size-4" strokeWidth={2.4} />
          </button>
        </div>
      </header>

      <main className="lg:pl-[232px]">
        <div className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">{children}</div>
      </main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-bg/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        {NAV_ITEMS.filter((n) => MOBILE_PRIMARY.includes(n.href)).map((item) => {
          const active = isActive(path, item.href);
          return (
            <Link key={item.href} href={item.href} className={cx("flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px]", active ? "text-accent" : "text-fg-3")}>
              <item.icon className="size-5" strokeWidth={active ? 2.2 : 1.8} />
              {item.label}
            </Link>
          );
        })}
        <button onClick={() => setMore(true)} className="flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] text-fg-3">
          <Menu className="size-5" strokeWidth={1.8} />
          Más
        </button>
      </nav>

      <Modal open={more} onClose={() => setMore(false)} title="Menú" size="sm">
        <div className="grid grid-cols-3 gap-2">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMore(false)}
              className={cx(
                "flex flex-col items-center gap-1.5 rounded-2xl p-3 text-xs",
                isActive(path, item.href) ? "bg-accent-soft text-accent" : "bg-surface-2/70 text-fg-2",
              )}
            >
              <item.icon className="size-5" />
              {item.label}
            </Link>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <button onClick={ui.toggleTheme} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-surface-2 text-sm text-fg-2">
            <Moon className="size-4" /> Tema
          </button>
          {!me?.integrations.auth.open && (
            <button onClick={() => logout(router)} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-surface-2 text-sm text-fg-2">
              <LogOut className="size-4" /> Salir
            </button>
          )}
        </div>
      </Modal>
    </div>
  );
}

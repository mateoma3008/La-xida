"use client";

import { CheckCircle2, Circle, Database, ExternalLink, KeyRound, Mail, RefreshCw, ShieldCheck, Sparkles, TrendingUp, TriangleAlert, Watch } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useUI } from "@/components/shell/ui-context";
import { Badge, Button, Card, cx, Field, Input, PageHeader, Segmented, Select, Skeleton, Toggle } from "@/components/ui";
import { browserTimeZone, revalidate, useCalendars, useMe, type Me } from "@/hooks/data";
import { api } from "@/lib/api";
import type { Settings } from "@/types";

type Tab = "general" | "integraciones" | "privacidad";

const OAUTH_ERRORS: Record<string, string> = {
  access_denied: "Cancelaste el permiso en Google.",
  invalid_state: "La autorización caducó. Vuelve a intentarlo.",
  token_exchange: "Google rechazó la autorización. Revisa client ID, secret y redirect URI.",
  google_not_configured: "Falta configurar GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el servidor.",
  oauth_error: "Error de OAuth en Google.",
};

export function SettingsView() {
  const params = useSearchParams();
  const router = useRouter();
  const { data: me, mutate } = useMe();
  const tab = (["general", "integraciones", "privacidad"].includes(params.get("tab") ?? "") ? params.get("tab") : "general") as Tab;
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const error = params.get("error");
    if (params.get("connected") === "google") toast.success("Google conectado");
    if (error) toast.error(OAUTH_ERRORS[error] ?? "No se pudo conectar");
    if (params.get("connected") || error) router.replace(`/ajustes?tab=${tab}`, { scroll: false });
  }, [params, router, tab]);

  async function update(patch: Partial<Settings>) {
    if (!me) return;
    mutate({ ...me, settings: { ...me.settings, ...patch } }, false);
    try {
      await api("PATCH", "/api/settings", patch);
      await revalidate("/api/me", "/api/agenda", "/api/calendar", "/api/portfolio", "/api/gmail");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
      mutate();
    }
  }

  return (
    <div>
      <PageHeader title="Configuración" />
      <Segmented
        className="mb-6"
        value={tab}
        onChange={(t) => router.replace(`/ajustes?tab=${t}`, { scroll: false })}
        options={[
          { value: "general", label: "General" },
          { value: "integraciones", label: "Integraciones" },
          { value: "privacidad", label: "Privacidad" },
        ]}
      />
      {!me ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : tab === "general" ? (
        <General me={me} update={update} />
      ) : tab === "integraciones" ? (
        <Integrations me={me} update={update} />
      ) : (
        <Privacy me={me} update={update} />
      )}
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-b border-line py-4 first:pt-0 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-[14px] font-medium">{label}</p>
        {hint && <p className="mt-0.5 text-xs leading-relaxed text-fg-3">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function General({ me, update }: { me: Me; update: (p: Partial<Settings>) => void }) {
  const s = me.settings;
  const [name, setName] = useState(s.name);
  const deviceTz = browserTimeZone();
  return (
    <div className="max-w-2xl space-y-5">
      <Card>
        <Row label="Tu nombre" hint="Para el saludo de la pantalla de inicio.">
          <Input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== s.name && update({ name: name.trim() })} className="w-48" maxLength={40} />
        </Row>
        <Row label="Zona horaria" hint={s.timezone !== deviceTz ? `Este dispositivo usa ${deviceTz}.` : "Coincide con este dispositivo."}>
          <div className="flex items-center gap-2">
            <span className="text-[13px] text-fg-2">{s.timezone}</span>
            {s.timezone !== deviceTz && (
              <Button size="sm" onClick={() => update({ timezone: deviceTz })}>
                Usar la del dispositivo
              </Button>
            )}
          </div>
        </Row>
        <Row label="Tema">
          <Segmented
            size="sm"
            value={s.theme}
            onChange={(theme) => update({ theme })}
            options={[
              { value: "system", label: "Sistema" },
              { value: "light", label: "Claro" },
              { value: "dark", label: "Oscuro" },
            ]}
          />
        </Row>
        <Row label="Moneda del portfolio" hint="Las posiciones en otra divisa se convierten con el tipo del BCE.">
          <Segmented size="sm" value={s.baseCurrency} onChange={(baseCurrency) => update({ baseCurrency })} options={[{ value: "EUR", label: "EUR" }, { value: "USD", label: "USD" }]} />
        </Row>
        <Row label="Recordatorio por defecto" hint="Para eventos nuevos creados desde la app.">
          <Select value={s.defaultReminderMin === null ? "none" : String(s.defaultReminderMin)} onChange={(e) => update({ defaultReminderMin: e.target.value === "none" ? null : Number(e.target.value) })} className="w-44">
            <option value="none">Sin recordatorio</option>
            {[5, 10, 15, 30, 60].map((m) => (
              <option key={m} value={m}>
                {m < 60 ? `${m} min antes` : "1 hora antes"}
              </option>
            ))}
          </Select>
        </Row>
        <Row label="Datos de ejemplo" hint="Eventos de ejemplo (marcados) mientras Google Calendar no esté conectado.">
          <Toggle checked={s.showDemoData} onChange={(showDemoData) => update({ showDemoData })} label="Datos de ejemplo" />
        </Row>
      </Card>
      <p className="px-1 text-xs text-fg-3">
        Atajos: <kbd className="rounded bg-surface-2 px-1">⌘K</kbd> command center · <kbd className="rounded bg-surface-2 px-1">N</kbd> agregar.
      </p>
    </div>
  );
}

function StatusDot({ state }: { state: "on" | "off" | "warn" }) {
  return state === "on" ? (
    <CheckCircle2 className="size-4 text-pos" />
  ) : state === "warn" ? (
    <TriangleAlert className="size-4 text-warn" />
  ) : (
    <Circle className="size-4 text-fg-3" />
  );
}

const connectUrl = (features: string, returnTo = "/ajustes?tab=integraciones") =>
  `/api/auth/google/start?intent=connect&features=${features}&returnTo=${encodeURIComponent(returnTo)}`;

async function disconnectGoogle() {
  if (!confirm("Se revocará el acceso de la app a tu cuenta de Google (Calendar, Gmail y salud) y se borrarán los tokens. ¿Continuar?")) return;
  try {
    await api("DELETE", "/api/integrations/google");
    await revalidate("/api/");
    toast.success("Google desconectado");
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "No se pudo desconectar");
  }
}

function Integrations({ me, update }: { me: Me; update: (p: Partial<Settings>) => void }) {
  const ui = useUI();
  const g = me.integrations.google;
  const cal = useCalendars(g.scopes.calendar && g.status === "connected");
  const calendars = cal.data?.calendars ?? [];
  const primary = calendars.find((c) => c.primary);
  const visible = new Set(calendars.filter((c) => c.visible).map((c) => c.id));
  const features = ["calendar", g.scopes.gmail && "gmail", g.scopes.health && "health"].filter(Boolean).join(",");

  function toggleCalendar(id: string, on: boolean) {
    const next = new Set(visible);
    if (on) next.add(id);
    else next.delete(id);
    update({ visibleCalendars: [...next] });
  }

  return (
    <div className="max-w-3xl space-y-5">
      <Card title="Google Calendar" subtitle="Fuente de verdad de tus eventos">
        {!g.configured ? (
          <GoogleSetupHelp />
        ) : (
          <>
            <div className="space-y-3 text-[14px]">
              <div className="flex items-center gap-2">
                <StatusDot state={g.status === "connected" && g.scopes.calendar ? "on" : g.status === "error" ? "warn" : "off"} />
                <span className="font-medium">{g.status === "error" ? "Hay que reconectar" : g.scopes.calendar ? "Conectado" : "No conectado"}</span>
              </div>
              {g.email && (
                <p className="text-fg-2">
                  Cuenta conectada: <b className="font-medium text-fg">{g.email}</b>
                </p>
              )}
              {g.scopes.calendar && (
                <p className="text-fg-2">
                  Calendario principal: <b className="font-medium text-fg">{primary?.summary ?? (cal.isLoading ? "…" : "—")}</b>
                </p>
              )}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {g.scopes.calendar && g.status === "connected" ? (
                <>
                  <Button size="sm" icon={<RefreshCw className="size-3.5" />} onClick={ui.sync}>
                    Sincronizar ahora
                  </Button>
                  <Button size="sm" variant="danger" onClick={disconnectGoogle}>
                    Desconectar
                  </Button>
                </>
              ) : (
                <a href={connectUrl(features || "calendar")}>
                  <Button variant="primary" size="sm">
                    {g.status === "error" ? "Reconectar Google" : "Conectar Google"}
                  </Button>
                </a>
              )}
            </div>
            {g.scopes.calendar && calendars.length > 0 && (
              <div className="mt-6 border-t border-line pt-5">
                <p className="mb-3 text-[13px] font-medium">Calendarios en el dashboard</p>
                <div className="space-y-2">
                  {calendars.map((c) => (
                    <label key={c.id} className="flex items-center gap-3 text-[14px]">
                      <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={visible.has(c.id)} onChange={(e) => toggleCalendar(c.id, e.target.checked)} />
                      <span className="size-2.5 rounded-full" style={{ background: c.color ?? "var(--fg-3)" }} />
                      <span className="flex-1 truncate">{c.summary}</span>
                      {c.primary && <Badge>Principal</Badge>}
                      {c.accessRole === "reader" || c.accessRole === "freeBusyReader" ? <Badge>Solo lectura</Badge> : null}
                    </label>
                  ))}
                </div>
                <Field label="Calendario para eventos nuevos" className="mt-5 max-w-xs">
                  <Select value={me.settings.defaultCalendarId ?? ""} onChange={(e) => update({ defaultCalendarId: e.target.value || null })}>
                    <option value="">Principal</option>
                    {calendars
                      .filter((c) => !c.primary && (c.accessRole === "owner" || c.accessRole === "writer"))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.summary}
                        </option>
                      ))}
                  </Select>
                </Field>
              </div>
            )}
          </>
        )}
      </Card>

      <IntegrationCard
        icon={<Mail className="size-4" />}
        title="Gmail · Importante"
        state={g.scopes.gmail ? "on" : "off"}
        status={g.scopes.gmail ? "Conectado (solo metadatos)" : "Opcional · no conectado"}
        description="Permiso gmail.metadata: la app ve asunto, remitente y fecha de tus 30 correos más recientes, nunca el contenido. Se clasifican en tu servidor con reglas simples (citas, reservas, confirmaciones, eventos, facturas). No se guardan ni se envían a IA."
        action={
          !g.configured ? null : g.scopes.gmail ? (
            <Toggle checked={me.settings.gmailEnabled} onChange={(gmailEnabled) => update({ gmailEnabled })} label="Usar Gmail" />
          ) : (
            <a href={connectUrl("calendar,gmail" + (g.scopes.health ? ",health" : ""))}>
              <Button size="sm">Conectar Gmail</Button>
            </a>
          )
        }
      />
      <IntegrationCard
        icon={<Watch className="size-4" />}
        title="Fitbit · Google Health API"
        state={g.scopes.health ? "on" : "off"}
        status={g.scopes.health ? "Conectado (solo lectura)" : "No conectado"}
        description="Pasos, distancia, calorías, frecuencia cardíaca en reposo, sueño y actividades. Requiere activar Google Health API en tu proyecto de Google Cloud (ver pantalla Fitness)."
        action={
          g.configured && !g.scopes.health ? (
            <a href={connectUrl("calendar,health" + (g.scopes.gmail ? ",gmail" : ""), "/fitness")}>
              <Button size="sm">Conectar Fitbit</Button>
            </a>
          ) : null
        }
      />
      <IntegrationCard
        icon={<TrendingUp className="size-4" />}
        title="Precios de mercado · Alpha Vantage"
        state={me.integrations.finance.configured ? "on" : "warn"}
        status={me.integrations.finance.configured ? "API key configurada en el servidor" : "Falta ALPHA_VANTAGE_API_KEY"}
        description="Solo se envían los símbolos (p. ej. AAPL, VWCE.DEX). Resultados cacheados para no gastar el límite gratuito (25 consultas/día)."
      />
      <IntegrationCard
        icon={<Sparkles className="size-4" />}
        title="IA (opcional)"
        state={me.integrations.ai.configured ? "on" : "off"}
        status={me.integrations.ai.configured ? `Proveedor: ${me.integrations.ai.provider}` : "No configurada (AI_PROVIDER + API key)"}
        description="Solo se usa si pulsas «Interpretar con IA» cuando el intérprete local no entiende un texto. Se envía únicamente ese texto y la fecha de hoy."
        action={<Toggle checked={me.settings.aiEnabled} disabled={!me.integrations.ai.configured} onChange={(aiEnabled) => update({ aiEnabled })} label="Activar IA" />}
      />
      <IntegrationCard
        icon={<Database className="size-4" />}
        title="Base de datos"
        state="on"
        status={me.integrations.database === "postgres" ? "PostgreSQL (DATABASE_URL)" : "Local (PGlite en .data/)"}
        description="Tareas, estudio, entrenamientos, posiciones y ajustes. Los eventos viven en Google Calendar."
      />
    </div>
  );
}

function IntegrationCard({ icon, title, state, status, description, action }: { icon: ReactNode; title: string; state: "on" | "off" | "warn"; status: string; description: string; action?: ReactNode }) {
  return (
    <Card>
      <div className="flex items-start gap-4">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-fg-2">{icon}</div>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">{title}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-fg-2">
            <StatusDot state={state} /> {status}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-fg-3">{description}</p>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </Card>
  );
}

function GoogleSetupHelp() {
  return (
    <div className="text-[13px] leading-relaxed text-fg-2">
      <p className="mb-3 flex items-center gap-2 font-medium text-fg">
        <KeyRound className="size-4 text-warn" /> Google OAuth no está configurado en el servidor
      </p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Crea un proyecto en Google Cloud Console y activa Google Calendar API (y Gmail API / Google Health API si las quieres).</li>
        <li>Configura la pantalla de consentimiento (tipo «Externo») y añádete como usuario de prueba.</li>
        <li>Crea un «ID de cliente OAuth» de tipo «Aplicación web» con la redirect URI <code className="rounded bg-surface-2 px-1">{typeof window !== "undefined" ? window.location.origin : ""}/api/auth/google/callback</code>.</li>
        <li>
          Pon <code className="rounded bg-surface-2 px-1">GOOGLE_CLIENT_ID</code> y <code className="rounded bg-surface-2 px-1">GOOGLE_CLIENT_SECRET</code> en <code className="rounded bg-surface-2 px-1">.env.local</code> y reinicia.
        </li>
      </ol>
      <p className="mt-3 text-xs text-fg-3">Guía completa paso a paso en el README del proyecto.</p>
    </div>
  );
}

function Privacy({ me, update }: { me: Me; update: (p: Partial<Settings>) => void }) {
  const g = me.integrations.google;
  const rows: { name: string; state: "on" | "off" | "warn"; status: string; detail: string; action?: ReactNode }[] = [
    {
      name: "Google Calendar",
      state: g.scopes.calendar ? (g.status === "error" ? "warn" : "on") : "off",
      status: g.scopes.calendar ? "conectado" : "no conectado",
      detail: "calendar.events + calendar.calendarlist.readonly. Los eventos no se copian a la base de datos.",
    },
    {
      name: "Gmail",
      state: g.scopes.gmail ? (me.settings.gmailEnabled ? "on" : "warn") : "off",
      status: g.scopes.gmail ? (me.settings.gmailEnabled ? "conectado" : "conectado · en pausa") : "no conectado",
      detail: "gmail.metadata: solo cabeceras (asunto, remitente, fecha). Nunca el cuerpo. Nada se guarda.",
      action: g.scopes.gmail ? <Toggle checked={me.settings.gmailEnabled} onChange={(gmailEnabled) => update({ gmailEnabled })} label="Usar Gmail" /> : undefined,
    },
    {
      name: "Fitness",
      state: g.scopes.health ? "on" : "off",
      status: g.scopes.health ? "conectado" : "no conectado",
      detail: "Google Health API, solo lectura. Datos agregados en memoria durante 15 min; no se guardan.",
    },
    {
      name: "Finanzas",
      state: "on",
      status: "configuración manual",
      detail: "Tus posiciones están en tu base de datos. Al proveedor de precios solo se le envían símbolos.",
    },
    {
      name: "IA",
      state: me.settings.aiEnabled && me.integrations.ai.configured ? "on" : "off",
      status: me.settings.aiEnabled && me.integrations.ai.configured ? "activada (bajo demanda)" : "desactivada",
      detail: "Nunca recibe tu calendario, correo, salud ni finanzas. Solo el texto que pides interpretar.",
    },
  ];
  return (
    <div className="max-w-3xl space-y-5">
      <Card>
        <div className="divide-y divide-line">
          {rows.map((r) => (
            <div key={r.name} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
              <div className="mt-0.5">
                <StatusDot state={r.state} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[14px]">
                  <b className="font-medium">{r.name}</b> <span className={cx("text-fg-2")}>· {r.status}</span>
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-fg-3">{r.detail}</p>
              </div>
              {r.action}
            </div>
          ))}
        </div>
      </Card>
      <Card title="Cómo se protegen tus datos">
        <ul className="space-y-2 text-[13px] leading-relaxed text-fg-2">
          <li className="flex gap-2">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-pos" /> Tokens de Google cifrados (AES-256-GCM) en el servidor. Nunca llegan al navegador ni a localStorage.
          </li>
          <li className="flex gap-2">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-pos" /> Sesión en cookie httpOnly firmada; claves y secretos solo en variables de entorno del servidor.
          </li>
          <li className="flex gap-2">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-pos" /> Permisos mínimos por función: puedes conectar Calendar sin dar acceso a Gmail ni a salud.
          </li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          {g.connected && (
            <Button size="sm" variant="danger" onClick={disconnectGoogle}>
              Desconectar Google (Calendar, Gmail y Fitness)
            </Button>
          )}
          <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">
            <Button size="sm" variant="ghost" icon={<ExternalLink className="size-3.5" />}>
              Permisos en tu cuenta de Google
            </Button>
          </a>
        </div>
        <p className="mt-3 text-xs text-fg-3">Google no permite retirar un solo permiso desde la app: para quitar solo Gmail o Fitness, desconecta y vuelve a conectar sin ellos (o pausa Gmail con el interruptor).</p>
      </Card>
    </div>
  );
}

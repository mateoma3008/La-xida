import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/server/auth";
import { authMode } from "@/server/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

const ERRORS: Record<string, string> = {
  email_not_allowed: "Esa cuenta de Google no está autorizada (ALLOWED_EMAILS).",
  access_denied: "Has cancelado el acceso con Google.",
  invalid_state: "La sesión de inicio caducó. Inténtalo de nuevo.",
  token_exchange: "Google rechazó el inicio de sesión. Revisa la configuración OAuth.",
  google_not_configured: "Google OAuth no está configurado en el servidor.",
  google_login_disabled: "El acceso con Google requiere ALLOWED_EMAILS.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  if (await getSession()) redirect("/");
  const mode = authMode();
  const error = typeof params.error === "string" ? (ERRORS[params.error] ?? "No se pudo iniciar sesión.") : null;
  const next = typeof params.next === "string" && params.next.startsWith("/") && !params.next.startsWith("//") ? params.next : "/";
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm animate-pop">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="relative mb-5 size-12 rounded-[14px] bg-fg">
            <div className="absolute inset-[12px] rounded-full border-[3px] border-bg" />
            <div className="absolute right-[8px] top-[8px] size-2.5 rounded-full bg-accent" />
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Life</h1>
          <p className="mt-1 text-sm text-fg-2">Tu centro de control personal</p>
        </div>
        <div className="rounded-3xl bg-surface p-6 shadow-card">
          {error && <p className="mb-4 rounded-xl bg-neg/[0.07] px-3 py-2.5 text-[13px] text-neg">{error}</p>}
          {mode.misconfigured ? (
            <p className="text-sm leading-relaxed text-fg-2">
              No hay ningún método de acceso configurado. Define <code className="rounded bg-surface-2 px-1">APP_PASSWORD</code> o Google OAuth con{" "}
              <code className="rounded bg-surface-2 px-1">ALLOWED_EMAILS</code> en las variables de entorno.
            </p>
          ) : (
            <LoginForm password={mode.password} google={mode.google} next={next} />
          )}
        </div>
      </div>
    </main>
  );
}

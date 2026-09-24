"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { api } from "@/lib/api";

export function LoginForm({ password, google, next }: { password: boolean; google: boolean; next: string }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api("POST", "/api/auth/login", { password: value });
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {google && (
        <a
          href={`/api/auth/google/start?intent=login&returnTo=${encodeURIComponent(next)}`}
          className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-surface-2 text-sm font-medium transition-colors hover:bg-surface-3"
        >
          <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
            <path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2-1.9 3.2-4.7 3.2-8z" />
            <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" />
            <path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9l3.7-2.8z" />
            <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" />
          </svg>
          Continuar con Google
        </a>
      )}
      {google && password && <div className="text-center text-xs text-fg-3">o</div>}
      {password && (
        <form onSubmit={submit} className="space-y-3">
          <Input type="password" autoFocus autoComplete="current-password" placeholder="Contraseña" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Contraseña" />
          {error && <p className="text-[13px] text-neg">{error}</p>}
          <Button type="submit" variant="primary" className="h-11 w-full" loading={loading} disabled={!value}>
            Entrar
          </Button>
        </form>
      )}
    </div>
  );
}

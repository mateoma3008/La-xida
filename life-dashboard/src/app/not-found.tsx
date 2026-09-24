import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-5xl font-semibold tracking-[-0.04em]">404</p>
      <p className="text-sm text-fg-2">Esta página no existe.</p>
      <Link href="/" className="mt-2 text-sm font-medium text-accent">
        Volver al inicio
      </Link>
    </main>
  );
}

"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
      <p className="text-lg font-semibold">Algo ha fallado</p>
      <p className="max-w-sm text-sm text-fg-2">Se produjo un error inesperado al mostrar esta sección. Tus datos no se han perdido.</p>
      <button onClick={reset} className="mt-2 rounded-full bg-surface-2 px-4 py-2 text-sm font-medium hover:bg-surface-3">
        Reintentar
      </button>
    </div>
  );
}

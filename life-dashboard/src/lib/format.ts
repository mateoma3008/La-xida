const DAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export const fmtTime = (d: Date | string) =>
  new Date(d).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export const fmtLongDate = (d: Date) => cap(d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }));

export const fmtShortDate = (d: Date) => d.toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "");

export const weekdayName = (d: Date) => DAY_NAMES[d.getDay()];

/** "Hoy", "Mañana", "Viernes", "Lun 6 oct" */
export function relativeDayLabel(d: Date, now = new Date()): string {
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(d) - start(now)) / 86_400_000);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  if (diff === -1) return "Ayer";
  if (diff > 1 && diff < 7) return cap(weekdayName(d));
  return cap(d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, ""));
}

export function greeting(now = new Date()) {
  const h = now.getHours();
  if (h >= 6 && h < 14) return "Buenos días";
  if (h >= 14 && h < 21) return "Buenas tardes";
  return "Buenas noches";
}

export const fmtMoney = (v: number | null | undefined, currency = "EUR", opts: { sign?: boolean } = {}) =>
  v === null || v === undefined
    ? "—"
    : new Intl.NumberFormat("es-ES", {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
        signDisplay: opts.sign ? "exceptZero" : "auto",
      }).format(v);

export const fmtPct = (v: number | null | undefined, digits = 2) =>
  v === null || v === undefined
    ? "—"
    : `${new Intl.NumberFormat("es-ES", { maximumFractionDigits: digits, minimumFractionDigits: digits, signDisplay: "exceptZero" }).format(v)} %`;

export const fmtNumber = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined ? "—" : new Intl.NumberFormat("es-ES", { maximumFractionDigits: digits }).format(v);

export function inRelative(target: Date, now = new Date()): string {
  const min = Math.round((target.getTime() - now.getTime()) / 60000);
  if (min <= 0) return "ahora";
  if (min < 60) return `en ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h < 24) return m && h < 3 ? `en ${h} h ${m} min` : `en ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "mañana" : `en ${d} días`;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

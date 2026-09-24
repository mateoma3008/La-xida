import { categorize } from "./categorize";
import { toDateKey } from "./time";
import type { DraftItem, ParsedCommand } from "@/types";

/**
 * Local Spanish parser for quick-add and the command palette.
 * Runs in the browser: free, instant and private. Designed so an AI fallback
 * can be plugged in (/api/ai/parse) when confidence is low.
 */

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  miércoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
  sábado: 6,
};
const MONTHS: Record<string, number> = {
  enero: 0,
  febrero: 1,
  marzo: 2,
  abril: 3,
  mayo: 4,
  junio: 5,
  julio: 6,
  agosto: 7,
  septiembre: 8,
  setiembre: 8,
  octubre: 9,
  noviembre: 10,
  diciembre: 11,
};
const WORD_NUM: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7 };

const pad = (n: number) => String(n).padStart(2, "0");
const hm = (h: number, m: number) => `${pad(h)}:${pad(m)}`;
const addDays = (d: Date, n: number) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  return x;
};

type Span = [number, number];

class Scanner {
  spans: Span[] = [];
  /** Working copy where consumed text is blanked out, so later patterns can't reuse it. */
  work: string;
  constructor(lower: string) {
    this.work = lower;
  }
  take(re: RegExp): RegExpExecArray | null {
    const m = re.exec(this.work);
    if (!m) return null;
    const start = m.index;
    const end = start + m[0].length;
    this.spans.push([start, end]);
    this.work = this.work.slice(0, start) + "\u0001".repeat(end - start) + this.work.slice(end);
    return m;
  }
  remainder(original: string) {
    let out = "";
    for (let i = 0; i < original.length; i++) out += this.spans.some(([a, b]) => i >= a && i < b) ? " " : original[i];
    return out;
  }
}

const B = "(?<![\\p{L}\\d])"; // word start (unicode-aware)
const E = "(?![\\p{L}\\d])"; // word end
const rx = (s: string) => new RegExp(`${B}${s}${E}`, "iu");

function toHour(h: number, m: number, hint: string | undefined): { h: number; m: number } {
  if (hint && /tarde|noche/.test(hint) && h < 12) h += 12;
  else if (!hint && h >= 1 && h <= 7) h += 12; // "a las 5" → 17:00
  if (h === 24) h = 0;
  return { h, m };
}

function minutesFrom(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** Adds minutes to HH:mm, capped at 23:59 (events never spill into the next day). */
export function plusMinutes(t: string, n: number) {
  const total = Math.min(minutesFrom(t) + n, 23 * 60 + 59);
  return hm(Math.floor(total / 60), total % 60);
}

export type DraftParse = {
  draft: DraftItem;
  target: "event" | "task";
  confidence: number;
  matched: { date: boolean; time: boolean };
};

export function parseDraft(input: string, now = new Date()): DraftParse {
  const original = input.trim();
  const lower = original.toLowerCase();
  const sc = new Scanner(lower);

  // ── explicit target keywords ───────────────────────────────────────────
  let target: "event" | "task" | null = null;
  if (sc.take(/^(tarea|pendiente|to-?do|recordar|recuérdame|recuerdame)\s*:?\s*/iu)) target = "task";
  else if (sc.take(/^(evento|cita)\s*:\s*/iu)) target = "event";
  sc.take(/^(crear|crea|añadir|añade|agregar|agrega|anotar|anota|apunta|programar|programa|poner|pon|nuevo|nueva)\s+/iu);
  if (sc.take(/^(un |una )?(evento|tarea)\s+(de\s+|para\s+)?/iu)) {
    target = /tarea/.test(lower.slice(sc.spans.at(-1)![0], sc.spans.at(-1)![1])) ? "task" : "event";
  }

  // ── part of day ("por la mañana" must go before the date "mañana") ─────
  let dayPart: string | undefined;
  const part = sc.take(rx("(por la|de la|a la|en la|esta)\\s+(mañana|manana|tarde|noche)"));
  if (part) dayPart = part[2].replace("manana", "mañana");
  if (sc.take(rx("(a\\s+)?mediod[ií]a"))) dayPart = "mediodía";

  // ── date ───────────────────────────────────────────────────────────────
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let date: Date | null = null;
  let m: RegExpExecArray | null;
  if (sc.take(rx("pasado\\s+ma[ñn]ana"))) date = addDays(today, 2);
  else if (sc.take(rx("ma[ñn]ana"))) date = addDays(today, 1);
  else if (sc.take(rx("hoy"))) date = today;
  else if ((m = sc.take(rx("dentro\\s+de\\s+(\\d+|un|una|dos|tres|cuatro|cinco|seis|siete)\\s+(d[ií]as?|semanas?)")))) {
    const n = Number(m[1]) || WORD_NUM[m[1]] || 1;
    date = addDays(today, /semana/.test(m[2]) ? n * 7 : n);
  } else if (sc.take(rx("(la\\s+)?(semana\\s+que\\s+viene|pr[oó]xima\\s+semana)"))) {
    const d = today.getDay();
    date = addDays(today, ((8 - d) % 7) || 7);
  } else if (sc.take(rx("(el\\s+)?fin\\s+de\\s+semana"))) {
    const d = today.getDay();
    date = d === 6 || d === 0 ? today : addDays(today, 6 - d);
  } else if (
    (m = sc.take(
      rx("(el\\s+|este\\s+|el\\s+pr[oó]ximo\\s+|pr[oó]ximo\\s+)?(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)(\\s+que\\s+viene|\\s+pr[oó]ximo)?"),
    ))
  ) {
    const wd = WEEKDAYS[m[2]];
    let diff = (wd - today.getDay() + 7) % 7;
    if (diff === 0 && !/este/.test(m[1] ?? "")) diff = 7;
    date = addDays(today, diff);
  } else if (
    (m = sc.take(rx("(el\\s+)?(d[ií]a\\s+)?(\\d{1,2})\\s+de\\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(\\s+de\\s+(\\d{4}))?")))
  ) {
    const day = Number(m[3]);
    const month = MONTHS[m[4]];
    let year = m[6] ? Number(m[6]) : today.getFullYear();
    if (!m[6] && new Date(year, month, day) < today) year++;
    date = new Date(year, month, day);
  } else if ((m = sc.take(rx("(el\\s+)?(\\d{1,2})/(\\d{1,2})(/(\\d{2,4}))?")))) {
    const day = Number(m[2]);
    const month = Number(m[3]) - 1;
    let year = m[5] ? Number(m[5].length === 2 ? `20${m[5]}` : m[5]) : today.getFullYear();
    if (!m[5] && new Date(year, month, day) < today) year++;
    date = new Date(year, month, day);
  } else if ((m = sc.take(rx("el\\s+(d[ií]a\\s+)?(\\d{1,2})")))) {
    const day = Number(m[2]);
    date = new Date(today.getFullYear(), today.getMonth(), day);
    if (date < today) date = new Date(today.getFullYear(), today.getMonth() + 1, day);
  }
  if (date && Number.isNaN(date.getTime())) date = null;

  // ── time ───────────────────────────────────────────────────────────────
  const H = "(\\d{1,2})(?:[:.h](\\d{2}))?\\s*(?:h|hrs?|horas)?";
  const HINT = "(?:\\s+de\\s+la\\s+(mañana|manana|tarde|noche))?";
  let startTime: string | null = null;
  let endTime: string | null = null;

  const range =
    sc.take(rx(`(?:de|desde)\\s+(?:las?\\s+)?${H}${HINT}\\s+(?:a|hasta)\\s+(?:las?\\s+)?${H}${HINT}`)) ??
    sc.take(rx(`(?:entre\\s+las?\\s+)${H}${HINT}\\s+y\\s+(?:las?\\s+)?${H}${HINT}`)) ??
    sc.take(rx(`(?:a\\s+las?\\s+)?(\\d{1,2})(?:[:.](\\d{2}))?()\\s*[-–]\\s*(\\d{1,2})(?:[:.](\\d{2}))?()`));
  if (range) {
    const hint = range[3] ?? range[6] ?? dayPart;
    let s = toHour(Number(range[1]), Number(range[2] ?? 0), range[3] || dayPart);
    let e = toHour(Number(range[4]), Number(range[5] ?? 0), range[6] || hint);
    if (e.h * 60 + e.m <= s.h * 60 + s.m && e.h + 12 < 24) e = { h: e.h + 12, m: e.m };
    if (s.h > 23 || e.h > 23 || s.m > 59 || e.m > 59) s = e = { h: -1, m: 0 };
    if (s.h >= 0) {
      startTime = hm(s.h, s.m);
      endTime = hm(e.h, e.m);
    }
  } else {
    const single =
      sc.take(rx(`a\\s+las?\\s+(\\d{1,2})(?:[:.](\\d{2}))?(\\s+y\\s+media|\\s+y\\s+cuarto|\\s+menos\\s+cuarto)?\\s*(?:h|horas)?${HINT}`)) ??
      sc.take(rx(`(\\d{1,2})[:.](\\d{2})()${HINT}`)) ??
      sc.take(rx(`(\\d{1,2})\\s*h()()${HINT}`));
    if (single) {
      let h = Number(single[1]);
      let min = Number(single[2] || 0);
      const frac = single[3] ?? "";
      if (/media/.test(frac)) min = 30;
      else if (/y\s+cuarto/.test(frac)) min = 15;
      else if (/menos/.test(frac)) {
        h -= 1;
        min = 45;
      }
      const t = toHour(h, min, single[4] || dayPart);
      if (t.h <= 23 && t.m <= 59) startTime = hm(t.h, t.m);
    } else if (dayPart) {
      startTime = dayPart === "mañana" ? "10:00" : dayPart === "mediodía" ? "13:00" : dayPart === "tarde" ? "17:00" : "21:00";
    }
  }

  // ── duration ("durante 2 horas", "1h30", "90 min", "hora y media") ─────
  let minutes = 0;
  if ((m = sc.take(rx("(?:durante\\s+)?(?:una\\s+)?hora\\s+y\\s+media")))) minutes = 90;
  else if ((m = sc.take(rx("(?:durante\\s+)?media\\s+hora")))) minutes = 30;
  else if ((m = sc.take(rx("(?:durante\\s+)?(\\d+)\\s*h\\s*(\\d{1,2})\\s*(?:min)?")))) minutes = Number(m[1]) * 60 + Number(m[2]);
  else if ((m = sc.take(rx("(?:durante\\s+)?(una|un|dos|tres|cuatro|\\d+(?:[.,]\\d+)?)\\s*(?:horas?|h)(\\s+y\\s+media)?"))))
    minutes = Math.round((WORD_NUM[m[1]] ?? Number(m[1].replace(",", "."))) * 60) + (m[2] ? 30 : 0);
  else if ((m = sc.take(rx("(?:durante\\s+)?(\\d+)\\s*(?:min|minutos)")))) minutes = Number(m[1]);
  if (minutes > 0 && startTime && !endTime && minutesFrom(startTime) + minutes < 24 * 60) endTime = plusMinutes(startTime, minutes);

  // ── title ──────────────────────────────────────────────────────────────
  const title = sc
    .remainder(original)
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;])/g, "$1")
    .trim()
    .replace(/^(?:(?:el|la|a|de|para|en|y|,|-|:)\s+)+/i, "")
    .replace(/(?:\s+(?:el|la|las|a|de|para|en|y|desde|hasta|,|-))+$/i, "")
    .replace(/[,.;:\-–\s]+$/, "")
    .trim();
  const cleanTitle = title ? title[0].toUpperCase() + title.slice(1) : "";

  const { kind, category } = categorize(cleanTitle || original);
  if (!target) target = startTime ? "event" : "task";
  if (target === "event" && !date && startTime) date = today;

  const confidence = (cleanTitle ? 0.4 : 0) + (date ? 0.3 : 0) + (startTime ? 0.3 : 0);
  return {
    draft: {
      title: cleanTitle,
      date: date ? toDateKey(date) : null,
      startTime,
      endTime: endTime ?? (startTime ? plusMinutes(startTime, 60) : null),
      category,
      kind: target === "task" && kind === "event" ? "task" : kind,
    },
    target,
    confidence,
    matched: { date: Boolean(date), time: Boolean(startTime) },
  };
}

/* ── command palette ────────────────────────────────────────────────────── */

const NAV: { re: RegExp; href: string; label: string }[] = [
  { re: /\b(tareas?|pendientes|to-?dos?)\b/, href: "/tareas", label: "Tareas" },
  { re: /\b(inversion(es)?|finanzas|portfolio|cartera|acciones|bolsa|apple|vwce)\b/, href: "/finanzas", label: "Finanzas" },
  { re: /\b(estudio|estudiar|materias?|examen(es)?)\b/, href: "/estudio", label: "Estudio" },
  { re: /\b(calendario|semana|mes)\b/, href: "/calendario", label: "Calendario" },
  { re: /\b(fitness|deporte|entrenamientos?|pasos|sueño|fitbit|salud)\b/, href: "/fitness", label: "Fitness" },
  { re: /\b(timeline|agenda|mi d[ií]a|cronolog)\w*/, href: "/timeline", label: "Timeline" },
  { re: /\b(ajustes|configuraci[oó]n|integraciones|privacidad|conectar)\b/, href: "/ajustes", label: "Ajustes" },
  { re: /\b(hoy)\b/, href: "/hoy", label: "Hoy" },
  { re: /\b(inicio|dashboard|home)\b/, href: "/", label: "Inicio" },
];

export function parseCommand(input: string, now = new Date()): ParsedCommand {
  const text = input.trim();
  if (!text) return { type: "unknown" };
  const lower = text.toLowerCase();

  // "qué tengo mañana / el viernes / hoy"
  if (/^(¿\s*)?(qu[eé]|que)\s+(tengo|hay)\b/.test(lower)) {
    const { draft } = parseDraft(lower.replace(/^(¿\s*)?(qu[eé]|que)\s+(tengo|hay)\s*/, ""), now);
    const date = draft.date ?? toDateKey(now);
    return { type: "navigate", href: `/timeline?date=${date}`, label: `Ver agenda del ${date}` };
  }
  if (/^(agregar|añadir|crear|nuevo|nueva)\s*(evento|tarea)?\s*$/.test(lower) || lower === "+") {
    return { type: "action", action: "open-add", label: "Agregar evento o tarea" };
  }
  if (/^(sincroniza|sincronizar|sync|actualizar)\b/.test(lower)) return { type: "action", action: "sync", label: "Sincronizar ahora" };
  if (/\b(modo oscuro|modo claro|tema|dark mode)\b/.test(lower)) return { type: "action", action: "toggle-theme", label: "Cambiar tema" };

  const isNavVerb = /^(ver|mostrar|muestra|abrir|abre|ir a|ve a|mis|mi)\b/.test(lower);
  const words = lower.split(/\s+/).length;
  if (isNavVerb || words <= 2) {
    const nav = NAV.find((n) => n.re.test(lower));
    if (nav) return { type: "navigate", href: nav.href, label: nav.label };
  }

  const parsed = parseDraft(text, now);
  if (!parsed.draft.title) return { type: "unknown" };
  return { type: "create", target: parsed.target, draft: parsed.draft, confidence: parsed.confidence };
}

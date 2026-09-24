import type { AgendaKind, Category } from "@/types";

/**
 * Deterministic keyword rules (free, private, instant). Used to label Google
 * events that weren't created from the app and to pre-fill quick-add drafts.
 */

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const RULES: { kind: AgendaKind; category: Category; words: RegExp }[] = [
  {
    kind: "study",
    category: "study",
    words: /\b(estudi\w*|examen\w*|repas\w*|deberes|clase\w*|tutoria|apuntes|matematicas|mates|lengua|ingles|fisica|quimica|historia|biologia|selectividad|ebau)\b/,
  },
  {
    kind: "workout",
    category: "fitness",
    words: /\b(entren\w*|gym|gimnasio|futbol|partido|correr|carrera|running|pesas|pecho|espalda|pierna\w*|hombro\w*|natacion|nadar|bici|ciclismo|padel|tenis|baloncesto|basket|yoga|cardio)\b/,
  },
  {
    kind: "appointment",
    category: "personal",
    words: /\b(cita|medico|dentista|doctor|consulta|revision|peluqueria|fisio|reunion|entrevista|ortodoncista)\b/,
  },
  { kind: "reminder", category: "personal", words: /\b(recordatorio|recordar|recuerdame|no olvidar)\b/ },
  { kind: "event", category: "finance", words: /\b(inversion\w*|bolsa|acciones|dividendo\w*|banco|factura\w*|pago|presupuesto)\b/ },
  { kind: "event", category: "projects", words: /\b(proyecto\w*|video\w*|youtube|tiktok|editar|edicion|web|app|cliente\w*|grabar|programar|codigo)\b/ },
];

export function categorize(text: string): { kind: AgendaKind; category: Category } {
  const t = norm(text);
  for (const rule of RULES) if (rule.words.test(t)) return { kind: rule.kind, category: rule.category };
  return { kind: "event", category: "other" };
}

export function kindForCategory(category: Category, fallback: AgendaKind = "event"): AgendaKind {
  if (category === "study") return "study";
  if (category === "fitness") return "workout";
  return fallback;
}

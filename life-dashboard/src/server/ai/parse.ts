import "server-only";
import { z } from "zod";
import { CATEGORIES, type DraftItem } from "@/types";
import { aiConfigured, env } from "../env";
import { HttpError } from "../http";
import { incrementCounter } from "../services/cache";

/**
 * Optional AI fallback for commands the local parser can't understand.
 * Privacy: only the typed command + today's date/time zone are sent.
 * Never calendar, email, health or finance data. Hard daily cap.
 */

const resultSchema = z.object({
  target: z.enum(["event", "task"]),
  title: z.string().min(1).max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
  category: z.enum(CATEGORIES),
});

export type AiParseResult = z.infer<typeof resultSchema>;

function prompt(text: string, today: string, weekday: string, tz: string) {
  return `Convierte este comando en español en un evento o tarea. Hoy es ${weekday} ${today} (zona horaria ${tz}).
Responde SOLO con JSON: {"target":"event"|"task","title":string,"date":"YYYY-MM-DD"|null,"startTime":"HH:mm"|null,"endTime":"HH:mm"|null,"category":"study"|"personal"|"projects"|"fitness"|"finance"|"other"}.
"target" es "event" si tiene hora concreta o es una cita/actividad; "task" si es algo por hacer. El título no debe incluir fecha ni hora.
Comando: ${JSON.stringify(text)}`;
}

async function callGemini(p: string): Promise<string> {
  const model = env.ai.model ?? "gemini-2.5-flash-lite";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": env.ai.geminiKey! },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: p }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: 300 },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json();
  if (!res.ok) throw new HttpError(502, data?.error?.message ?? "Error del proveedor de IA");
  return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

async function callOpenAI(p: string): Promise<string> {
  const model = env.ai.model ?? "gpt-5-mini";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.ai.openaiKey}` },
    body: JSON.stringify({ model, messages: [{ role: "user", content: p }], response_format: { type: "json_object" } }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json();
  if (!res.ok) throw new HttpError(502, data?.error?.message ?? "Error del proveedor de IA");
  return data?.choices?.[0]?.message?.content ?? "";
}

export async function aiParse(text: string, tz: string): Promise<DraftItem & { target: "event" | "task" }> {
  if (!aiConfigured()) throw new HttpError(400, "La IA no está configurada en el servidor");
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
  const used = await incrementCounter(`ai:count:${today}`);
  if (used > env.ai.dailyLimit) throw new HttpError(429, "Límite diario de IA alcanzado");
  const weekday = new Intl.DateTimeFormat("es-ES", { timeZone: tz, weekday: "long" }).format(now);

  const p = prompt(text.slice(0, 300), today, weekday, tz);
  const raw = env.ai.provider === "gemini" ? await callGemini(p) : await callOpenAI(p);
  let parsed: AiParseResult;
  try {
    parsed = resultSchema.parse(JSON.parse(raw.replace(/^```json|```$/g, "").trim()));
  } catch {
    throw new HttpError(502, "La IA devolvió una respuesta no válida");
  }
  const kind = parsed.category === "study" ? "study" : parsed.category === "fitness" ? "workout" : parsed.target === "task" ? "task" : "event";
  return { ...parsed, kind };
}

import "server-only";
import type { ImportantEmail } from "@/types";
import { cached, googleFetch } from "./client";

/**
 * Conservative "Important" feed.
 * - Scope gmail.metadata: only headers/labels are readable, never the body.
 * - Only the 30 most recent INBOX messages; only Subject/From/Date headers.
 * - Classified locally with keyword rules. Nothing is stored in the database
 *   and nothing is sent to any AI service.
 */

const GM = "https://gmail.googleapis.com/gmail/v1/users/me";

type GMessage = {
  id: string;
  threadId: string;
  labelIds?: string[];
  internalDate?: string;
  payload?: { headers?: { name: string; value: string }[] };
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const RULES: { kind: ImportantEmail["kind"]; re: RegExp }[] = [
  { kind: "invoice", re: /\b(factura|invoice|recibo|receipt|justificante de pago|cargo en tu cuenta)\b/ },
  { kind: "booking", re: /\b(reserva|booking|reservation|reservado|check-in|billete|boarding|tarjeta de embarque)\b/ },
  { kind: "appointment", re: /\b(cita|appointment|consulta medica|turno)\b/ },
  { kind: "event", re: /\b(entradas?|tickets?|evento|invitacion|invitation|concierto|webinar|convocatoria)\b/ },
  { kind: "confirmation", re: /\b(confirmacion|confirmado|confirmada|confirmed|confirmation|tu pedido|your order|enviado|shipped)\b/ },
];

export function classifyEmail(subject: string, labels: string[]): ImportantEmail["kind"] | null {
  if (labels.includes("CATEGORY_PROMOTIONS") || labels.includes("SPAM")) return null;
  const s = norm(subject);
  for (const rule of RULES) if (rule.re.test(s)) return rule.kind;
  // Gmail's own "important" signal, restricted to unread personal mail.
  if (labels.includes("IMPORTANT") && labels.includes("UNREAD") && labels.includes("CATEGORY_PERSONAL")) return "important";
  return null;
}

const senderName = (from: string) => from.replace(/<[^>]+>/, "").replace(/"/g, "").trim() || from;

export async function importantEmails(userId: string, accountEmail: string | null): Promise<ImportantEmail[]> {
  return cached(`${userId}|gmail|important`, 10 * 60_000, async () => {
    const list = await googleFetch<{ messages?: { id: string }[] }>(userId, "gmail", `${GM}/messages?labelIds=INBOX&maxResults=30`);
    const params = "format=metadata&metadataHeaders=Subject&metadataHeaders=From&fields=id,threadId,labelIds,internalDate,payload/headers";
    const messages = await Promise.all(
      (list.messages ?? []).map((m) => googleFetch<GMessage>(userId, "gmail", `${GM}/messages/${m.id}?${params}`).catch(() => null)),
    );
    const cutoff = Date.now() - 14 * 86_400_000;
    const result: ImportantEmail[] = [];
    for (const m of messages) {
      if (!m) continue;
      const date = Number(m.internalDate ?? 0);
      if (date < cutoff) continue;
      const header = (name: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
      const subject = header("Subject") || "(Sin asunto)";
      const kind = classifyEmail(subject, m.labelIds ?? []);
      if (!kind) continue;
      const auth = accountEmail ? `?authuser=${encodeURIComponent(accountEmail)}` : "";
      result.push({
        id: m.id,
        threadId: m.threadId,
        subject,
        from: senderName(header("From")),
        date: new Date(date).toISOString(),
        kind,
        link: `https://mail.google.com/mail/${auth}#all/${m.threadId}`,
      });
    }
    return result.slice(0, 12);
  });
}

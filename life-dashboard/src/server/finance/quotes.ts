import "server-only";
import type { Quote } from "@/types";
import { env } from "../env";
import { readCache, writeCache } from "../services/cache";

/**
 * Market data:
 * - Quotes: Alpha Vantage GLOBAL_QUOTE (official API, free key, 25 requests/day).
 *   The key only lives on the server. US tickers as-is (AAPL); XETRA uses the
 *   ".DEX" suffix (VWCE.DEX). Free data is end-of-day / delayed.
 * - FX: Frankfurter (ECB reference rates, no key).
 * Results are cached in the database; if a provider fails we serve the last
 * known value marked as stale instead of breaking the dashboard.
 */

export const PROVIDER_NAME = "Alpha Vantage";

export class QuoteError extends Error {}

type AVGlobalQuote = Record<string, string>;

export function parseAlphaVantage(symbol: string, body: unknown, currency: string): Quote {
  const data = body as { "Global Quote"?: AVGlobalQuote; Note?: string; Information?: string; "Error Message"?: string };
  if (data.Note || data.Information) throw new QuoteError("Límite de peticiones de Alpha Vantage alcanzado");
  if (data["Error Message"]) throw new QuoteError("Símbolo no válido para Alpha Vantage");
  const q = data["Global Quote"];
  if (!q || !q["05. price"]) throw new QuoteError(`Sin datos para ${symbol}`);
  const price = Number(q["05. price"]);
  const previousClose = Number(q["08. previous close"]);
  const change = Number(q["09. change"]);
  const changePct = Number(String(q["10. change percent"]).replace("%", ""));
  if (![price, previousClose, change, changePct].every(Number.isFinite)) throw new QuoteError(`Respuesta inválida para ${symbol}`);
  return {
    symbol,
    price,
    previousClose,
    change,
    changePct,
    currency,
    asOf: q["07. latest trading day"] ?? null,
    fetchedAt: new Date().toISOString(),
    source: PROVIDER_NAME,
    stale: false,
  };
}

const inflight = new Map<string, Promise<Quote>>();

async function fetchQuote(symbol: string, currency: string): Promise<Quote> {
  if (!env.alphaVantageKey) throw new QuoteError("Falta ALPHA_VANTAGE_API_KEY en el servidor");
  const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${env.alphaVantageKey}`;
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new QuoteError(`Alpha Vantage respondió ${res.status}`);
  return parseAlphaVantage(symbol, await res.json(), currency);
}

export async function getQuote(symbol: string, currency: string, force = false): Promise<{ quote: Quote | null; error?: string }> {
  const key = `quote:${symbol}`;
  const hit = await readCache<Quote>(key);
  const ttl = env.priceCacheMinutes * 60_000;
  // Even when forced, never hit the provider more than once every 5 minutes per symbol.
  const minAge = force ? 5 * 60_000 : ttl;
  if (hit && Date.now() - hit.fetchedAt.getTime() < minAge) return { quote: { ...hit.data, stale: false } };

  try {
    let p = inflight.get(symbol);
    if (!p) {
      p = fetchQuote(symbol, currency).finally(() => inflight.delete(symbol));
      inflight.set(symbol, p);
    }
    const quote = await p;
    await writeCache(key, quote);
    return { quote };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error obteniendo el precio";
    if (hit) return { quote: { ...hit.data, stale: true }, error: message };
    return { quote: null, error: message };
  }
}

export async function getFxRate(from: string, to: string): Promise<{ rate: number; asOf: string | null } | null> {
  if (from === to) return { rate: 1, asOf: null };
  const key = `fx:${from}:${to}`;
  const hit = await readCache<{ rate: number; asOf: string | null }>(key);
  if (hit && Date.now() - hit.fetchedAt.getTime() < 12 * 3600_000) return hit.data;
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    const data = await res.json();
    const rate = Number(data?.rates?.[to]);
    if (!res.ok || !Number.isFinite(rate)) throw new Error("FX no disponible");
    const value = { rate, asOf: data.date ?? null };
    await writeCache(key, value);
    return value;
  } catch {
    return hit?.data ?? null;
  }
}

import "server-only";
import type { PortfolioResponse, PositionView } from "@/types";
import { env } from "../env";
import { listPositions } from "../services/records";
import { getSettings } from "../services/settings";
import { getFxRate, getQuote, PROVIDER_NAME } from "./quotes";

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export async function getPortfolio(userId: string, force = false): Promise<PortfolioResponse> {
  const [positions, settings] = await Promise.all([listPositions(userId), getSettings(userId)]);
  const base = settings.baseCurrency;

  const symbols = new Map(positions.map((p) => [p.symbol, p.currency]));
  const quotes = new Map(await Promise.all([...symbols].map(async ([s, c]) => [s, await getQuote(s, c, force)] as const)));
  const currencies = new Set(positions.map((p) => p.currency));
  const fx = Object.fromEntries(
    (await Promise.all([...currencies].map(async (c) => [c, await getFxRate(c, base)] as const))).filter(([, r]) => r !== null),
  ) as Record<string, { rate: number; asOf: string | null }>;

  const views: PositionView[] = positions.map((p) => {
    const { quote, error } = quotes.get(p.symbol) ?? { quote: null };
    const rate = fx[p.currency]?.rate;
    const costBasis = p.quantity * p.avgPrice;
    const marketValue = quote ? p.quantity * quote.price : null;
    const dayChange = quote ? p.quantity * quote.change : null;
    const totalReturn = marketValue !== null ? marketValue - costBasis : null;
    const conv = (v: number | null) => (v === null || rate === undefined ? null : round(v * rate));
    return {
      ...p,
      quote,
      quoteError: error,
      marketValue: marketValue === null ? null : round(marketValue),
      costBasis: round(costBasis),
      dayChange: dayChange === null ? null : round(dayChange),
      totalReturn: totalReturn === null ? null : round(totalReturn),
      totalReturnPct: totalReturn !== null && costBasis > 0 ? round((totalReturn / costBasis) * 100) : null,
      marketValueBase: conv(marketValue),
      costBasisBase: conv(costBasis),
      dayChangeBase: conv(dayChange),
    };
  });

  const complete = views.length > 0 && views.every((v) => v.marketValueBase !== null && v.dayChangeBase !== null && v.costBasisBase !== null);
  const sum = (key: "marketValueBase" | "dayChangeBase" | "costBasisBase") =>
    complete ? round(views.reduce((acc, v) => acc + (v[key] ?? 0), 0)) : null;
  const totalValue = sum("marketValueBase");
  const dayChange = sum("dayChangeBase");
  // The invested amount only depends on your cost basis + FX, not on live prices.
  const totalCost = views.length && views.every((v) => v.costBasisBase !== null) ? round(views.reduce((a, v) => a + (v.costBasisBase ?? 0), 0)) : null;
  const totalReturn = complete && totalValue !== null && totalCost !== null ? round(totalValue - totalCost) : null;

  return {
    baseCurrency: base,
    positions: views,
    summary: {
      totalValue,
      dayChange,
      dayChangePct: totalValue !== null && dayChange !== null && totalValue - dayChange > 0 ? round((dayChange / (totalValue - dayChange)) * 100) : null,
      totalCost,
      totalReturn,
      totalReturnPct: totalReturn !== null && totalCost ? round((totalReturn / totalCost) * 100) : null,
      complete,
    },
    provider: { name: PROVIDER_NAME, configured: Boolean(env.alphaVantageKey) },
    fx,
  };
}

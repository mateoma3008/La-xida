"use client";

import { AlertTriangle, Pencil, Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, Button, Card, cx, Empty, ErrorNote, Field, IconButton, Input, Modal, PageHeader, Select, Skeleton, Stat } from "@/components/ui";
import { revalidate, usePortfolio } from "@/hooks/data";
import { api } from "@/lib/api";
import { fmtMoney, fmtNumber, fmtPct, fmtTime } from "@/lib/format";
import type { Position, PositionView } from "@/types";

const PRESETS: Omit<Position, "id" | "quantity" | "avgPrice">[] = [
  { ticker: "AAPL", name: "Apple", symbol: "AAPL", currency: "USD" },
  { ticker: "VWCE", name: "Vanguard FTSE All-World", symbol: "VWCE.DEX", currency: "EUR" },
];

const tone = (v: number | null | undefined) => (v == null ? "" : v > 0 ? "text-pos" : v < 0 ? "text-neg" : "");

export function FinanceView() {
  const { data, error, isLoading, mutate } = usePortfolio();
  const [modal, setModal] = useState<Partial<Position> | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    try {
      const fresh = await fetch("/api/portfolio?refresh=1").then((r) => r.json());
      await mutate(fresh, false);
    } finally {
      setRefreshing(false);
    }
  }

  const base = data?.baseCurrency ?? "EUR";
  const s = data?.summary;
  const quotes = (data?.positions ?? []).map((p) => p.quote).filter(Boolean);
  const lastFetch = quotes.map((q) => q!.fetchedAt).sort().at(-1);
  const anyStale = quotes.some((q) => q!.stale);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Finanzas"
        subtitle="Panel informativo de tus inversiones"
        action={
          <>
            <Button size="sm" variant="ghost" icon={<RefreshCw className={cx("size-3.5", refreshing && "animate-spin")} />} onClick={refresh} disabled={!data?.positions.length}>
              Actualizar precios
            </Button>
            <Button variant="primary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => setModal({})}>
              Añadir posición
            </Button>
          </>
        }
      />

      {data && !data.provider.configured && (
        <div className="flex items-start gap-3 rounded-2xl bg-warn/10 px-4 py-3 text-[13px] text-fg-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
          <p>
            <b className="font-medium text-fg">Precios no configurados.</b> Añade <code className="rounded bg-surface px-1">ALPHA_VANTAGE_API_KEY</code> en las variables de entorno del servidor (es gratis). Sin ella no se muestran precios: nunca se inventan.
          </p>
        </div>
      )}

      {error ? (
        <ErrorNote message="No se pudo cargar el portfolio." onRetry={() => mutate()} />
      ) : isLoading || !data ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : data.positions.length === 0 ? (
        <Card>
          <Empty
            title="Añade tus posiciones"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {PRESETS.map((p) => (
                  <Button key={p.ticker} size="sm" onClick={() => setModal(p)}>
                    + {p.name} ({p.ticker})
                  </Button>
                ))}
              </div>
            }
          >
            Introduce ticker, cantidad y precio medio de compra. Solo es informativo: no hay compra ni venta.
          </Empty>
        </Card>
      ) : (
        <>
          <Card title="Portfolio">
            <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
              <Stat label="Valor total" value={fmtMoney(s?.totalValue, base)} />
              <Stat label="Variación del día" value={<span className={tone(s?.dayChange)}>{fmtMoney(s?.dayChange, base, { sign: true })}</span>} sub={<span className={tone(s?.dayChangePct)}>{fmtPct(s?.dayChangePct)}</span>} />
              <Stat label="Rentabilidad total" value={<span className={tone(s?.totalReturn)}>{fmtMoney(s?.totalReturn, base, { sign: true })}</span>} sub={<span className={tone(s?.totalReturnPct)}>{fmtPct(s?.totalReturnPct)}</span>} />
              <Stat label="Invertido" value={fmtMoney(s?.totalCost, base)} />
            </div>
            <p className="mt-5 border-t border-line pt-3 text-xs text-fg-3">
              Precios: {data.provider.name}
              {lastFetch ? ` · consultado a las ${fmtTime(lastFetch)}` : ""} · datos con retraso (cierre o intradía diferido). Divisa: tipos de referencia del BCE.
              {!s?.complete && " · Totales incompletos: falta algún precio o tipo de cambio."}
              {anyStale && " · Algún precio es el último conocido (el proveedor no respondió)."}
            </p>
          </Card>
          <div className="grid gap-5 md:grid-cols-2">
            {data.positions.map((p) => (
              <PositionCard key={p.id} p={p} base={base} onEdit={() => setModal(p)} />
            ))}
          </div>
        </>
      )}

      {modal && <PositionModal initial={modal} onClose={() => setModal(null)} />}
    </div>
  );
}

function PositionCard({ p, base, onEdit }: { p: PositionView; base: string; onEdit: () => void }) {
  const q = p.quote;
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <span className="text-[15px]">{p.name ?? p.ticker}</span>
          <Badge>{p.ticker}</Badge>
          {q?.stale && <Badge tone="warn">Último conocido</Badge>}
        </span>
      }
      action={
        <IconButton label="Editar posición" onClick={onEdit}>
          <Pencil className="size-3.5" />
        </IconButton>
      }
    >
      {q ? (
        <div className="flex items-baseline gap-3">
          <span className="tabular text-[28px] font-semibold tracking-[-0.03em]">{fmtMoney(q.price, p.currency)}</span>
          <span className={cx("tabular text-sm font-medium", tone(q.change))}>
            {fmtMoney(q.change, p.currency, { sign: true })} · {fmtPct(q.changePct)}
          </span>
        </div>
      ) : (
        <div>
          <p className="text-[28px] font-semibold tracking-[-0.03em] text-fg-3">—</p>
          <p className="text-xs text-fg-3">{p.quoteError ?? "Precio no disponible"}</p>
        </div>
      )}
      <dl className="tabular mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
        <div>
          <dt className="text-xs text-fg-3">Valor de mi posición</dt>
          <dd className="mt-0.5 font-medium">
            {fmtMoney(p.marketValue, p.currency)}
            {p.currency !== base && p.marketValueBase != null && <span className="ml-1 text-fg-3">≈ {fmtMoney(p.marketValueBase, base)}</span>}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-fg-3">Variación hoy</dt>
          <dd className={cx("mt-0.5 font-medium", tone(p.dayChange))}>{fmtMoney(p.dayChange, p.currency, { sign: true })}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-3">Cantidad · precio medio</dt>
          <dd className="mt-0.5">
            {fmtNumber(p.quantity, 4)} × {fmtMoney(p.avgPrice, p.currency)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-fg-3">Rentabilidad</dt>
          <dd className={cx("mt-0.5 font-medium", tone(p.totalReturn))}>
            {fmtMoney(p.totalReturn, p.currency, { sign: true })} <span className="font-normal">({fmtPct(p.totalReturnPct)})</span>
          </dd>
        </div>
      </dl>
      {q?.asOf && <p className="mt-4 text-[11px] text-fg-3">Sesión del {new Date(`${q.asOf}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · {q.source}</p>}
    </Card>
  );
}

function PositionModal({ initial, onClose }: { initial: Partial<Position>; onClose: () => void }) {
  const [ticker, setTicker] = useState(initial.ticker ?? "");
  const [name, setName] = useState(initial.name ?? "");
  const [symbol, setSymbol] = useState(initial.symbol ?? "");
  const [currency, setCurrency] = useState(initial.currency ?? "EUR");
  const [quantity, setQuantity] = useState(initial.quantity != null ? String(initial.quantity) : "");
  const [avgPrice, setAvgPrice] = useState(initial.avgPrice != null ? String(initial.avgPrice) : "");
  const [busy, setBusy] = useState(false);
  const num = (v: string) => Number(v.replace(",", "."));
  const valid = ticker.trim() && (symbol.trim() || ticker.trim()) && num(quantity) >= 0 && quantity !== "" && avgPrice !== "" && num(avgPrice) >= 0;

  async function save() {
    setBusy(true);
    const body = { ticker: ticker.trim(), name: name.trim() || null, symbol: (symbol || ticker).trim(), currency, quantity: num(quantity), avgPrice: num(avgPrice) };
    try {
      await (initial.id ? api("PATCH", `/api/portfolio/positions/${initial.id}`, body) : api("POST", "/api/portfolio/positions", body));
      await revalidate("/api/portfolio");
      toast.success("Posición guardada");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
      setBusy(false);
    }
  }

  async function remove() {
    if (!initial.id || !confirm(`¿Eliminar ${initial.ticker} del panel?`)) return;
    await api("DELETE", `/api/portfolio/positions/${initial.id}`);
    await revalidate("/api/portfolio");
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={initial.id ? `Editar ${initial.ticker}` : "Añadir posición"}
      footer={
        <>
          {initial.id && (
            <Button variant="danger" onClick={remove} className="mr-auto">
              Eliminar
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} loading={busy} disabled={!valid}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ticker">
          <Input value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} placeholder="AAPL" maxLength={20} />
        </Field>
        <Field label="Nombre">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Apple" maxLength={80} />
        </Field>
        <Field label="Cantidad">
          <Input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Precio medio de compra">
          <Input inputMode="decimal" value={avgPrice} onChange={(e) => setAvgPrice(e.target.value)} placeholder="0,00" />
        </Field>
        <Field label="Símbolo del proveedor" hint="Alpha Vantage: AAPL, VWCE.DEX (Xetra)">
          <Input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder={ticker || "AAPL"} maxLength={30} />
        </Field>
        <Field label="Divisa">
          <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

"use client";

import { useMemo, useState } from "react";
import { HelpCircle } from "lucide-react";
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/format";
import type { Scenario, StockBundle } from "@/lib/types";
import type { AdjustedPoint } from "@/lib/simulate";
import { TradingViewChart } from "@/components/TradingViewChart";

type Metric = "revenue" | "netIncome";

const METRICS: { id: Metric; label: string; color: string }[] = [
  { id: "revenue", label: "Revenue", color: "var(--series-revenue)" },
  { id: "netIncome", label: "Net Income", color: "var(--series-income)" },
];

interface ChartRow {
  label: string;
  actual: number | null;
  fitted: number | null;
  errorPct: number | null;
  forecast: number | null;
  band: [number, number] | null;
}

interface ForecastChartProps {
  bundle: StockBundle;
  scenario: Scenario;
  adjustedPoints: AdjustedPoint[];
}

export default function ForecastChart({ bundle, scenario, adjustedPoints }: ForecastChartProps) {
  const [metric, setMetric] = useState<Metric>("revenue");
  const [chartEngine, setChartEngine] = useState<"forecast" | "tradingview">("forecast");
  const [showTable, setShowTable] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const currency = bundle.stats.currency;
  const active = METRICS.find((m) => m.id === metric)!;

  const historicalFitted = bundle.forecast.historicalFitted || [];

  const rows = useMemo<ChartRow[]>(() => {
    const out: ChartRow[] = bundle.quarters.map((q, idx) => {
      const hf = historicalFitted[idx];
      const fitVal = hf ? (metric === "revenue" ? hf.fittedRevenue : hf.fittedNetIncome) : null;
      const errVal = hf ? (metric === "revenue" ? hf.revenueErrorPct : hf.netIncomeErrorPct) : null;
      return {
        label: q.label,
        actual: q[metric],
        fitted: fitVal,
        errorPct: errVal,
        forecast: null,
        band: null,
      };
    });
    // Bridge the forecast line to the last actual point so it connects visually.
    const lastActual = [...out].reverse().find((r) => r.actual != null);
    if (lastActual) lastActual.forecast = lastActual.actual;

    for (const p of adjustedPoints) {
      const values = p[metric];
      out.push({
        label: p.label,
        actual: null,
        fitted: null,
        errorPct: null,
        forecast: values ? values[scenario] : null,
        band: values ? [values.lower, values.upper] : null,
      });
    }
    return out;
  }, [bundle.quarters, adjustedPoints, metric, scenario, historicalFitted]);

  const forecastStartLabel = bundle.quarters.at(-1)?.label;

  if (!bundle.forecast.available) {
    return (
      <section aria-label="Forecast chart" className="rounded-lg border border-line bg-surface-1 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Live Market Telemetry & Technical Chart · {bundle.symbol}
            </h2>
            <p className="text-xs text-muted">
              {bundle.forecast.reason ?? "Recent listing / ramping up quarterly SEC/NSE filings."} Interactive 60FPS TradingView chart active.
            </p>
          </div>
          <span className="rounded bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-400 border border-emerald-500/20 shadow-xs">
            TRADINGVIEW ACTIVE
          </span>
        </div>
        <div className="w-full">
          <TradingViewChart symbol={bundle.symbol} />
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Forecast chart" className="rounded-lg border border-line bg-surface-1 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Quarterly {active.label}: actuals vs. model forecast
          </h2>
          <p className="text-xs text-muted">
            {bundle.forecast.confidenceIntervalPercent}% confidence band ·{" "}
            {bundle.forecast.method} · scenario: {scenario}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Engine Selector */}
          <div className="flex rounded-md border border-line bg-surface-2 p-0.5">
            <button
              type="button"
              onClick={() => setChartEngine("forecast")}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                chartEngine === "forecast" ? "bg-surface-1 text-foreground shadow font-bold" : "text-secondary hover:text-foreground"
              }`}
            >
              ML Forecast
            </button>
            <button
              type="button"
              onClick={() => setChartEngine("tradingview")}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                chartEngine === "tradingview" ? "bg-emerald-500 text-black shadow font-bold" : "text-secondary hover:text-foreground"
              }`}
            >
              TradingView 60FPS
            </button>
          </div>

          <div className="flex rounded-md border border-line bg-surface-2 p-0.5" role="group" aria-label="Metric">
            {METRICS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                aria-pressed={metric === m.id}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                  metric === m.id ? "bg-surface-1 text-foreground shadow" : "text-secondary hover:text-foreground"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            aria-pressed={showTable}
            className="rounded-md border border-line bg-surface-2 px-3 py-1 text-xs text-secondary hover:text-foreground"
          >
            {showTable ? "Chart" : "Table"}
          </button>
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            aria-pressed={showHelp}
            aria-label="Explain the forecast and scenarios"
            className={`rounded-md border border-line bg-surface-2 p-1.5 transition-colors ${
              showHelp ? "text-foreground" : "text-secondary hover:text-foreground"
            }`}
          >
            <HelpCircle className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      {showHelp && (
        <div className="mb-3 rounded-md border border-line bg-surface-2/60 p-3 text-xs leading-relaxed text-secondary">
          <p className="mb-2 font-semibold text-foreground">How to read this forecast</p>
          <p className="mb-2">
            The solid line is what the company actually reported each quarter. The model draws a
            straight-line trend through those quarters and extends it 4 quarters ahead — that
            extension is the dashed line. Because no forecast is exact, three scenarios show the
            realistic range:
          </p>
          <ul className="mb-2 space-y-1">
            <li>
              <span className="font-medium text-foreground">Base Case</span> — the trend simply
              continues. This is the model&apos;s direct prediction.
            </li>
            <li>
              <span className="font-medium text-up">Optimistic</span> — the company does better
              than its trend (a strong quarter). Numbers shift up by one typical forecast-error.
            </li>
            <li>
              <span className="font-medium text-down">Pessimistic</span> — the company falls short
              of its trend (a weak quarter). Numbers shift down by the same amount.
            </li>
          </ul>
          <p>
            The shaded band is wider than all three: the model expects the real result to land
            inside it about 4 times out of 5. A wide band means the past quarters were volatile, so
            treat the forecast as a rough range — not a promise. Switching the scenario in the top
            bar updates every metric card and this chart together.
          </p>
        </div>
      )}

      <div className="mb-2 flex items-center gap-4 text-xs text-secondary" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-5 rounded" style={{ background: active.color }} />
          Actual
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className="h-0.5 w-5 rounded"
            style={{
              backgroundImage: `repeating-linear-gradient(90deg, ${active.color} 0 4px, transparent 4px 7px)`,
            }}
          />
          Forecast ({scenario})
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-5 rounded-sm" style={{ background: active.color, opacity: 0.18 }} />
          Confidence band
        </span>
      </div>

      {chartEngine === "tradingview" ? (
        <div className="w-full">
          <TradingViewChart symbol={bundle.symbol} />
        </div>
      ) : showTable ? (
        <div className="max-h-80 overflow-auto terminal-scroll">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-surface-1 text-muted">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Quarter</th>
                <th className="py-1.5 pr-3 font-medium">Actual</th>
                <th className="py-1.5 pr-3 font-medium">Fitted (Cross-Check)</th>
                <th className="py-1.5 pr-3 font-medium">Fit Dev %</th>
                <th className="py-1.5 pr-3 font-medium">Forecast ({scenario})</th>
                <th className="py-1.5 font-medium">Confidence band</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {rows.map((r) => (
                <tr key={r.label} className="border-t border-line text-secondary">
                  <td className="py-1.5 pr-3">{r.label}</td>
                  <td className="py-1.5 pr-3 text-foreground">{formatMoney(r.actual, currency)}</td>
                  <td className="py-1.5 pr-3">{formatMoney(r.fitted, currency)}</td>
                  <td className="py-1.5 pr-3">
                    {r.errorPct != null ? (
                      <span className={`px-1 py-0.5 rounded text-[11px] font-medium ${r.errorPct <= 5 ? "bg-up/10 text-up" : r.errorPct <= 15 ? "bg-amber-500/10 text-amber-400" : "bg-down/10 text-down"}`}>
                        {r.errorPct}%
                      </span>
                    ) : "—"}
                  </td>
                  <td className="py-1.5 pr-3">{r.band ? formatMoney(r.forecast, currency) : "—"}</td>
                  <td className="py-1.5">
                    {r.band ? `${formatMoney(r.band[0], currency)} – ${formatMoney(r.band[1], currency)}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 8 }}>
              <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                axisLine={{ stroke: "var(--border)" }}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => formatMoney(v, currency, 0)}
                width={70}
              />
              <Tooltip
                cursor={{ stroke: "var(--text-muted)", strokeDasharray: "3 3" }}
                contentStyle={{
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
                labelStyle={{ color: "var(--foreground)", fontWeight: 600 }}
                formatter={(value, name) => {
                  if (name === "band" && Array.isArray(value)) {
                    return [
                      `${formatMoney(value[0] as number, currency)} – ${formatMoney(value[1] as number, currency)}`,
                      "Confidence band",
                    ];
                  }
                  return [
                    formatMoney(value as number, currency),
                    name === "actual" ? "Actual" : `Forecast (${scenario})`,
                  ];
                }}
              />
              {forecastStartLabel && (
                <ReferenceLine
                  x={forecastStartLabel}
                  stroke="var(--text-muted)"
                  strokeDasharray="4 4"
                  label={{
                    value: "forecast →",
                    position: "insideTopRight",
                    fill: "var(--text-muted)",
                    fontSize: 11,
                  }}
                />
              )}
              <Area
                dataKey="band"
                stroke="none"
                fill={active.color}
                fillOpacity={0.14}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                dataKey="actual"
                stroke={active.color}
                strokeWidth={2}
                dot={{ r: 3, fill: active.color, strokeWidth: 0 }}
                activeDot={{ r: 5, stroke: "var(--surface-1)", strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                dataKey="forecast"
                stroke={active.color}
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={{ r: 3, fill: "var(--surface-1)", stroke: active.color, strokeWidth: 1.5 }}
                activeDot={{ r: 5, stroke: "var(--surface-1)", strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

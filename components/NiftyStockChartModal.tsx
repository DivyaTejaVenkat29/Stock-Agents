"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart2,
  Calendar,
  CandlestickChart,
  Clock,
  Eye,
  LineChart as LineChartIcon,
  Maximize2,
  RefreshCw,
  Target,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchStockChart } from "@/lib/api";
import { formatNumber, formatPercent, formatStockPrice } from "@/lib/format";
import type { StockChartPoint, StockChartResponse } from "@/lib/types";

interface NiftyStockChartModalProps {
  symbol: string | null;
  name?: string;
  isOpen: boolean;
  onClose: () => void;
  onForecastClick?: (symbol: string) => void;
}

const RANGES = [
  { id: "1d", label: "1D", interval: "5m", sub: "5-min real-time" },
  { id: "5d", label: "5D", interval: "15m", sub: "15-min bars" },
  { id: "1mo", label: "1M", interval: "1d", sub: "Daily candles" },
  { id: "6mo", label: "6M", interval: "1d", sub: "Daily trend" },
  { id: "1y", label: "1Y", interval: "1wk", sub: "Weekly bars" },
  { id: "5y", label: "5Y", interval: "1mo", sub: "Monthly trend" },
  { id: "max", label: "MAX", interval: "1mo", sub: "All history" },
];

export default function NiftyStockChartModal({
  symbol,
  name,
  isOpen,
  onClose,
  onForecastClick,
}: NiftyStockChartModalProps) {
  const [activeRange, setActiveRange] = useState("1mo");
  const [chartType, setChartType] = useState<"area" | "candle">("area");
  const [data, setData] = useState<StockChartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadChart = (sym: string, rng: string) => {
    setLoading(true);
    setError(null);
    const rangeObj = RANGES.find((r) => r.id === rng);
    fetchStockChart(sym, rng, rangeObj?.interval)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message || "Failed to load stock chart");
        setLoading(false);
      });
  };

  useEffect(() => {
    if (isOpen && symbol) {
      loadChart(symbol, activeRange);
    }
  }, [isOpen, symbol, activeRange]);

  if (!isOpen || !symbol) return null;

  const isGreen = (data?.changePercent ?? 0) >= 0;
  const currency = data?.currency || "INR";
  const points = data?.points || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-2 sm:p-4 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative w-full max-w-4xl rounded-xl border border-line bg-surface-1 p-3.5 sm:p-6 shadow-2xl terminal-scroll max-h-[94vh] overflow-y-auto space-y-4"
      >
        {/* Top Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="rounded-lg bg-rev/10 p-2 border border-rev/30">
              <CandlestickChart className="h-5 w-5 text-rev" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-lg sm:text-xl font-bold text-foreground">{symbol}</span>
                <span className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-muted border border-line">
                  {currency}
                </span>
                <span className="flex items-center gap-1 rounded bg-up/10 border border-up/30 px-1.5 py-0.5 text-[10px] font-semibold text-up">
                  <span className="h-1.5 w-1.5 rounded-full bg-up animate-pulse" />
                  Live Market
                </span>
              </div>
              <h2 className="text-xs sm:text-sm font-medium text-secondary truncate max-w-xs sm:max-w-md">
                {name || data?.shortName || symbol}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onForecastClick && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onForecastClick(symbol);
                }}
                className="flex items-center gap-1.5 rounded-md bg-rev px-3 py-1.5 text-xs font-bold text-background hover:bg-rev/90 transition-all shadow-sm"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Full ML Forecast</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-line bg-surface-2 p-1.5 text-secondary hover:text-foreground transition-colors"
            >
              <X className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
          </div>
        </div>

        {/* Price & Summary Strip */}
        {data && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-2/40 p-3">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-2xl sm:text-3xl font-bold text-foreground">
                {formatStockPrice(data.currentPrice, currency)}
              </span>
              <span
                className={`flex items-center font-mono text-sm sm:text-base font-bold ${
                  isGreen ? "text-up" : "text-down"
                }`}
              >
                {isGreen ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                {isGreen ? "+" : ""}
                {formatNumber(data.change, 2)} ({formatPercent(data.changePercent, 2)})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-secondary">
              <div>
                <span className="text-muted text-[10px] uppercase font-sans">Period High: </span>
                <span className="text-foreground font-semibold">{formatStockPrice(data.high, currency)}</span>
              </div>
              <div>
                <span className="text-muted text-[10px] uppercase font-sans">Period Low: </span>
                <span className="text-foreground font-semibold">{formatStockPrice(data.low, currency)}</span>
              </div>
              {data.targetMeanPrice && (
                <div className="rounded bg-rev/10 px-2 py-0.5 border border-rev/30 text-rev">
                  <span className="text-[10px] uppercase font-sans">Analyst Target: </span>
                  <span className="font-bold">{formatStockPrice(data.targetMeanPrice, currency)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Timeframe & Chart Style Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Timeframe Range Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto terminal-scroll rounded-lg border border-line bg-surface-2/60 p-1">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setActiveRange(r.id)}
                className={`rounded px-2.5 sm:px-3 py-1 font-mono text-xs font-semibold transition-all ${
                  activeRange === r.id
                    ? "bg-accent text-surface-0 shadow-xs"
                    : "text-muted hover:text-foreground"
                }`}
                title={r.sub}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* Chart Type Toggle & Refresh */}
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-line bg-surface-2/60 p-1">
              <button
                type="button"
                onClick={() => setChartType("area")}
                className={`flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-all ${
                  chartType === "area" ? "bg-surface-1 text-foreground shadow-xs" : "text-muted hover:text-foreground"
                }`}
              >
                <AreaChartIcon className="h-3.5 w-3.5" />
                <span>Area</span>
              </button>
              <button
                type="button"
                onClick={() => setChartType("candle")}
                className={`flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-all ${
                  chartType === "candle" ? "bg-surface-1 text-foreground shadow-xs" : "text-muted hover:text-foreground"
                }`}
              >
                <CandlestickChart className="h-3.5 w-3.5" />
                <span>OHLC</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => symbol && loadChart(symbol, activeRange)}
              className="rounded-lg border border-line bg-surface-2 p-2 text-muted hover:text-foreground transition-colors"
              title="Refresh live chart"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-accent" : ""}`} />
            </button>
          </div>
        </div>

        {/* Interactive Chart Canvas */}
        <div className="rounded-lg border border-line bg-surface-2/20 p-3 sm:p-4 min-h-[320px]">
          {loading ? (
            <div className="flex h-72 w-full flex-col items-center justify-center space-y-2 text-xs text-muted">
              <RefreshCw className="h-6 w-6 animate-spin text-rev" />
              <span>Fetching live real-time chart data for {symbol}…</span>
            </div>
          ) : error ? (
            <div className="flex h-72 w-full flex-col items-center justify-center space-y-3 text-xs text-down">
              <div className="rounded-lg bg-down/10 border border-down/30 p-3 max-w-md text-center">
                <span>{error}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => symbol && loadChart(symbol, activeRange)}
                  className="rounded-md border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-2/80 transition-colors flex items-center gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRange("1mo")}
                  className="rounded-md bg-rev px-3 py-1.5 text-xs font-bold text-background hover:bg-rev/90 transition-colors"
                >
                  <span>Switch to 1M Historical</span>
                </button>
              </div>
            </div>
          ) : points.length === 0 ? (
            <div className="flex h-72 w-full flex-col items-center justify-center space-y-2 text-xs text-muted">
              <span>No historical data available for this range.</span>
              <button
                type="button"
                onClick={() => setActiveRange("1mo")}
                className="rounded-md bg-rev px-3 py-1.5 text-xs font-bold text-background hover:bg-rev/90 transition-colors"
              >
                <span>View 1M Trend</span>
              </button>
            </div>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={points} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={isGreen ? "#22c55e" : "#ef4444"} stopOpacity={0.4} />
                      <stop offset="95%" stopColor={isGreen ? "#22c55e" : "#ef4444"} stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" opacity={0.5} />
                  <XAxis dataKey="displayTime" stroke="#737373" fontSize={11} tickLine={false} />
                  <YAxis
                    domain={["auto", "auto"]}
                    stroke="#737373"
                    fontSize={11}
                    tickLine={false}
                    tickFormatter={(v) => `${Number(v).toFixed(0)}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "#f8fafc",
                    }}
                    formatter={(val: any, name: any) => {
                      if (name === "close") return [`${formatStockPrice(Number(val), currency)}`, "Close Price"];
                      if (name === "high") return [`${formatStockPrice(Number(val), currency)}`, "High"];
                      if (name === "low") return [`${formatStockPrice(Number(val), currency)}`, "Low"];
                      if (name === "open") return [`${formatStockPrice(Number(val), currency)}`, "Open"];
                      if (name === "volume") return [`${Number(val).toLocaleString()}`, "Volume"];
                      return [val, name];
                    }}
                    labelFormatter={(label, p) => {
                      const pt = p?.[0]?.payload;
                      return pt?.date || label;
                    }}
                  />

                  {/* Target Price Line Benchmark */}
                  {data?.targetMeanPrice && (
                    <ReferenceLine
                      y={data.targetMeanPrice}
                      stroke="#38bdf8"
                      strokeDasharray="4 4"
                      label={{
                        value: `Target: ${data.targetMeanPrice}`,
                        fill: "#38bdf8",
                        fontSize: 10,
                        position: "insideTopRight",
                      }}
                    />
                  )}

                  {chartType === "area" ? (
                    <Area
                      type="monotone"
                      dataKey="close"
                      stroke={isGreen ? "#22c55e" : "#ef4444"}
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#priceGradient)"
                    />
                  ) : (
                    <>
                      <Line
                        type="monotone"
                        dataKey="high"
                        stroke="#f59e0b"
                        strokeWidth={1}
                        dot={false}
                        name="high"
                      />
                      <Line
                        type="monotone"
                        dataKey="close"
                        stroke={isGreen ? "#22c55e" : "#ef4444"}
                        strokeWidth={2}
                        dot={false}
                        name="close"
                      />
                      <Line
                        type="monotone"
                        dataKey="low"
                        stroke="#a855f7"
                        strokeWidth={1}
                        dot={false}
                        name="low"
                      />
                    </>
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Footer Note */}
        <div className="flex items-center justify-between text-[11px] text-muted border-t border-line/60 pt-2 font-mono">
          <span>Live real-time feed via yfinance</span>
          <span>Timeframe: {RANGES.find((r) => r.id === activeRange)?.sub}</span>
        </div>
      </motion.div>
    </div>
  );
}

function AreaChartIcon({ className }: { className?: string }) {
  return <LineChartIcon className={className} />;
}

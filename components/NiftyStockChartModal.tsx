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
  { id: "1d", label: "1D", interval: "1m", sub: "1-min real-time ticks" },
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
  const [activeRange, setActiveRange] = useState("1d");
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
          ) : chartType === "area" ? (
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

                  <Area
                    type="monotone"
                    dataKey="close"
                    stroke={isGreen ? "#22c55e" : "#ef4444"}
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#priceGradient)"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            /* True High-Fidelity Candlestick Chart (OHLC) */
            <InteractiveCandlestickGraph
              points={points}
              currency={currency}
              targetMeanPrice={data?.targetMeanPrice}
              currentPrice={data?.currentPrice}
            />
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

interface CandlestickGraphProps {
  points: StockChartPoint[];
  currency: string;
  targetMeanPrice?: number | null;
  currentPrice?: number;
}

function InteractiveCandlestickGraph({
  points,
  currency,
  targetMeanPrice,
  currentPrice,
}: CandlestickGraphProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);

  if (!points || points.length === 0) return null;

  // Filter valid points
  const validPoints = points.map((p) => ({
    ...p,
    open: p.open ?? p.close,
    high: p.high ?? Math.max(p.open ?? p.close, p.close),
    low: p.low ?? Math.min(p.open ?? p.close, p.close),
    close: p.close,
    volume: p.volume ?? 0,
  }));

  const minPrice = Math.min(...validPoints.map((p) => p.low));
  const maxPrice = Math.max(...validPoints.map((p) => p.high));
  const priceMargin = (maxPrice - minPrice) * 0.05 || maxPrice * 0.02 || 1;
  const domainMin = minPrice - priceMargin;
  const domainMax = maxPrice + priceMargin;
  const priceRange = domainMax - domainMin || 1;

  const maxVolume = Math.max(...validPoints.map((p) => p.volume), 1);

  const activePoint = hoverIndex !== null && validPoints[hoverIndex] ? validPoints[hoverIndex] : validPoints[validPoints.length - 1];
  const activeChange = activePoint ? activePoint.close - activePoint.open : 0;
  const activeChangePct = activePoint && activePoint.open > 0 ? (activeChange / activePoint.open) * 100 : 0;
  const isActiveGreen = activeChange >= 0;

  // SVG Chart Layout
  const chartHeight = 310;
  const volumeHeight = 55;
  const mainHeight = chartHeight - volumeHeight - 25;
  const padLeft = 10;
  const padRight = 62;
  const padTop = 22;
  const padBottom = 20;

  // Horizontal Grid Lines (5 price ticks)
  const gridSteps = 5;
  const gridPrices = Array.from({ length: gridSteps + 1 }, (_, i) => {
    return domainMin + (i / gridSteps) * priceRange;
  });

  return (
    <div className="w-full flex flex-col space-y-2 select-none">
      {/* Top Interactive OHLC HUD Bar */}
      {activePoint && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded bg-black/60 border border-white/10 px-3 py-1.5 font-mono text-[11px] text-muted">
          <div className="flex items-center gap-1.5 text-foreground font-semibold">
            <span className="text-secondary">{activePoint.date || activePoint.displayTime}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <span className="text-muted">O: </span>
              <span className="text-foreground font-semibold">{formatStockPrice(activePoint.open, currency)}</span>
            </div>
            <div>
              <span className="text-muted">H: </span>
              <span className="text-foreground font-semibold">{formatStockPrice(activePoint.high, currency)}</span>
            </div>
            <div>
              <span className="text-muted">L: </span>
              <span className="text-foreground font-semibold">{formatStockPrice(activePoint.low, currency)}</span>
            </div>
            <div>
              <span className="text-muted">C: </span>
              <span className={`font-bold ${isActiveGreen ? "text-up" : "text-down"}`}>
                {formatStockPrice(activePoint.close, currency)}
              </span>
            </div>
            <div className={`font-bold ${isActiveGreen ? "text-up" : "text-down"}`}>
              {isActiveGreen ? "+" : ""}
              {activeChange.toFixed(2)} ({isActiveGreen ? "+" : ""}
              {activeChangePct.toFixed(2)}%)
            </div>
            {activePoint.volume > 0 && (
              <div>
                <span className="text-muted">Vol: </span>
                <span className="text-foreground">{activePoint.volume.toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SVG Candlestick Viewport */}
      <div className="relative w-full h-[320px] rounded-lg bg-[#0a0f1d] border border-white/5 overflow-hidden">
        <svg
          className="w-full h-full cursor-crosshair"
          viewBox={`0 0 800 ${chartHeight}`}
          preserveAspectRatio="none"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const mouseX = ((e.clientX - rect.left) / rect.width) * 800;
            const mouseY = ((e.clientY - rect.top) / rect.height) * chartHeight;
            const usableWidth = 800 - padLeft - padRight;
            const slotWidth = usableWidth / Math.max(validPoints.length, 1);
            const idx = Math.min(
              Math.max(Math.floor((mouseX - padLeft) / slotWidth), 0),
              validPoints.length - 1
            );
            setHoverIndex(idx);
            setMousePos({ x: mouseX, y: mouseY });
          }}
          onMouseLeave={() => {
            setHoverIndex(null);
            setMousePos(null);
          }}
        >
          <defs>
            <linearGradient id="volUpGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22c55e" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#22c55e" stopOpacity="0.1" />
            </linearGradient>
            <linearGradient id="volDownGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef4444" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="0.1" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines & Price Labels */}
          {gridPrices.map((price, i) => {
            const y = padTop + (1 - (price - domainMin) / priceRange) * mainHeight;
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={800 - padRight}
                  y2={y}
                  stroke="#1e293b"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <text
                  x={800 - padRight + 6}
                  y={y + 3.5}
                  fill="#64748b"
                  fontSize="9.5"
                  fontFamily="monospace"
                >
                  {Number(price).toFixed(price > 100 ? 1 : 2)}
                </text>
              </g>
            );
          })}

          {/* Target Price Benchmark Line */}
          {targetMeanPrice && targetMeanPrice >= domainMin && targetMeanPrice <= domainMax && (
            <g>
              {(() => {
                const targetY = padTop + (1 - (targetMeanPrice - domainMin) / priceRange) * mainHeight;
                return (
                  <>
                    <line
                      x1={padLeft}
                      y1={targetY}
                      x2={800 - padRight}
                      y2={targetY}
                      stroke="#38bdf8"
                      strokeWidth="1.2"
                      strokeDasharray="5 4"
                    />
                    <rect
                      x={800 - padRight + 2}
                      y={targetY - 7}
                      width={padRight - 4}
                      height={14}
                      fill="#0284c7"
                      rx="2"
                    />
                    <text
                      x={800 - padRight + 5}
                      y={targetY + 3}
                      fill="#ffffff"
                      fontSize="9"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      TP: {Number(targetMeanPrice).toFixed(0)}
                    </text>
                  </>
                );
              })()}
            </g>
          )}

          {/* Current Live Price Horizontal Guideline */}
          {currentPrice && currentPrice >= domainMin && currentPrice <= domainMax && (
            <g>
              {(() => {
                const liveY = padTop + (1 - (currentPrice - domainMin) / priceRange) * mainHeight;
                return (
                  <>
                    <line
                      x1={padLeft}
                      y1={liveY}
                      x2={800 - padRight}
                      y2={liveY}
                      stroke="#06b6d4"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                    <rect
                      x={800 - padRight + 2}
                      y={liveY - 7}
                      width={padRight - 4}
                      height={14}
                      fill="#0891b2"
                      rx="2"
                    />
                    <text
                      x={800 - padRight + 5}
                      y={liveY + 3}
                      fill="#ffffff"
                      fontSize="9"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      ₹{Number(currentPrice).toFixed(1)}
                    </text>
                  </>
                );
              })()}
            </g>
          )}

          {/* Candlesticks & Volume Bars Rendering */}
          {(() => {
            const usableWidth = 800 - padLeft - padRight;
            const slotWidth = usableWidth / Math.max(validPoints.length, 1);
            const candleWidth = Math.max(Math.min(slotWidth * 0.72, 11), 1.8);
            const volumeBaseline = chartHeight - padBottom;

            return validPoints.map((p, idx) => {
              const xCenter = padLeft + idx * slotWidth + slotWidth / 2;
              const isUp = p.close >= p.open;
              const candleColor = isUp ? "#22c55e" : "#ef4444";
              const wickColor = isUp ? "#4ade80" : "#f87171";

              const openY = padTop + (1 - (p.open - domainMin) / priceRange) * mainHeight;
              const closeY = padTop + (1 - (p.close - domainMin) / priceRange) * mainHeight;
              const highY = padTop + (1 - (p.high - domainMin) / priceRange) * mainHeight;
              const lowY = padTop + (1 - (p.low - domainMin) / priceRange) * mainHeight;

              const bodyTop = Math.min(openY, closeY);
              const bodyHeight = Math.max(Math.abs(closeY - openY), 1.6);

              // Volume bar height
              const volBarH = (p.volume / maxVolume) * volumeHeight;

              return (
                <g key={idx} className="transition-opacity">
                  {/* Volume Bar */}
                  {p.volume > 0 && (
                    <rect
                      x={xCenter - candleWidth / 2}
                      y={volumeBaseline - volBarH}
                      width={candleWidth}
                      height={volBarH}
                      fill={`url(${isUp ? "#volUpGrad" : "#volDownGrad"})`}
                      rx="0.5"
                    />
                  )}

                  {/* High-Low Wick Line */}
                  <line
                    x1={xCenter}
                    y1={highY}
                    x2={xCenter}
                    y2={lowY}
                    stroke={wickColor}
                    strokeWidth={candleWidth > 4 ? 1.4 : 1.0}
                    strokeLinecap="round"
                  />

                  {/* Real Body Rect */}
                  <rect
                    x={xCenter - candleWidth / 2}
                    y={bodyTop}
                    width={candleWidth}
                    height={bodyHeight}
                    fill={candleColor}
                    stroke={isUp ? "#16a34a" : "#dc2626"}
                    strokeWidth={candleWidth > 4 ? 0.8 : 0.4}
                    rx={candleWidth > 5 ? 1 : 0.4}
                  />
                </g>
              );
            });
          })()}

          {/* Interactive Mouse Crosshairs */}
          {mousePos && hoverIndex !== null && validPoints[hoverIndex] && (
            <g>
              {(() => {
                const usableWidth = 800 - padLeft - padRight;
                const slotWidth = usableWidth / Math.max(validPoints.length, 1);
                const crossX = padLeft + hoverIndex * slotWidth + slotWidth / 2;
                const crossY = mousePos.y;
                const hoveredPrice = domainMax - ((crossY - padTop) / mainHeight) * priceRange;

                return (
                  <>
                    {/* Vertical Crosshair */}
                    <line
                      x1={crossX}
                      y1={padTop}
                      x2={crossX}
                      y2={chartHeight - padBottom}
                      stroke="#94a3b8"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    {/* Horizontal Crosshair */}
                    <line
                      x1={padLeft}
                      y1={crossY}
                      x2={800 - padRight}
                      y2={crossY}
                      stroke="#94a3b8"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    {/* Hovered Y-Price Tag */}
                    {hoveredPrice >= domainMin && hoveredPrice <= domainMax && (
                      <g>
                        <rect
                          x={800 - padRight + 2}
                          y={crossY - 8}
                          width={padRight - 4}
                          height={16}
                          fill="#334155"
                          stroke="#64748b"
                          strokeWidth="1"
                          rx="2"
                        />
                        <text
                          x={800 - padRight + 5}
                          y={crossY + 3.5}
                          fill="#ffffff"
                          fontSize="9.5"
                          fontWeight="bold"
                          fontFamily="monospace"
                        >
                          {Number(hoveredPrice).toFixed(1)}
                        </text>
                      </g>
                    )}
                  </>
                );
              })()}
            </g>
          )}

          {/* Bottom X-Axis Time Labels */}
          {(() => {
            const usableWidth = 800 - padLeft - padRight;
            const slotWidth = usableWidth / Math.max(validPoints.length, 1);
            const step = Math.max(1, Math.floor(validPoints.length / 7));

            return validPoints.map((p, idx) => {
              if (idx % step !== 0 && idx !== validPoints.length - 1) return null;
              const xPos = padLeft + idx * slotWidth + slotWidth / 2;
              return (
                <text
                  key={idx}
                  x={xPos}
                  y={chartHeight - 6}
                  fill="#64748b"
                  fontSize="9.5"
                  textAnchor="middle"
                  fontFamily="monospace"
                >
                  {p.displayTime || p.date}
                </text>
              );
            });
          })()}
        </svg>
      </div>
    </div>
  );
}

function AreaChartIcon({ className }: { className?: string }) {
  return <LineChartIcon className={className} />;
}


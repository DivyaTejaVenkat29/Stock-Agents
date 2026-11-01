"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  createChart,
  ColorType,
  CandlestickSeries,
  HistogramSeries,
  AreaSeries,
  LineSeries,
  IChartApi,
  type UTCTimestamp,
  type Time,
} from "lightweight-charts";
import { BarChart2, CandlestickChart, RefreshCw, TrendingUp } from "lucide-react";
import { fetchStockChart } from "@/lib/api";
import type { StockChartResponse } from "@/lib/types";
import { formatPercent, formatStockPrice } from "@/lib/format";

interface TradingViewChartProps {
  symbol: string;
}

const RANGES = [
  { id: "1d", label: "1D" },
  { id: "5d", label: "5D" },
  { id: "1mo", label: "1M" },
  { id: "6mo", label: "6M" },
  { id: "1y", label: "1Y" },
  { id: "max", label: "MAX" },
];

export function TradingViewChart({ symbol }: TradingViewChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const [activeRange, setActiveRange] = useState<string>("1mo");
  const [chartType, setChartType] = useState<"area" | "candlestick">("candlestick");
  const [showEma, setShowEma] = useState(true);

  const [chartData, setChartData] = useState<StockChartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (sym: string, rng: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStockChart(sym, rng);
      setChartData(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load live chart data";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (symbol) {
      loadData(symbol, activeRange);
    }
  }, [symbol, activeRange, loadData]);

  // Construct chart canvas when chartData, chartType, showEma changes
  useEffect(() => {
    if (!chartContainerRef.current || !chartData) return;

    chartContainerRef.current.innerHTML = "";

    const currency = chartData.currency || (symbol.endsWith(".NS") || symbol.endsWith(".BO") ? "INR" : "USD");
    const currSymbol = currency === "INR" ? "₹" : "$";
    const isIntraday = activeRange === "1d" || activeRange === "5d";

    const chart = createChart(chartContainerRef.current, {
      width: chartContainerRef.current.clientWidth,
      height: 380,
      layout: {
        background: { type: ColorType.Solid, color: "#0b1120" },
        textColor: "#94a3b8",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "#1e293b40" },
        horzLines: { color: "#1e293b40" },
      },
      crosshair: {
        vertLine: { color: "#10b981", width: 1, style: 3 },
        horzLine: { color: "#10b981", width: 1, style: 3 },
      },
      localization: {
        priceFormatter: (p: number) =>
          `${currSymbol}${p.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      },
      rightPriceScale: {
        borderColor: "#1e293b",
        scaleMargins: { top: 0.1, bottom: 0.2 },
      },
      timeScale: {
        borderColor: "#1e293b",
        timeVisible: isIntraday,
        secondsVisible: false,
      },
    });

    chartRef.current = chart;

    // Deduplicate & sort points
    const seenTimes = new Set<string | number>();
    const validCandles: Array<{
      time: Time;
      open: number;
      high: number;
      low: number;
      close: number;
      volume: number;
    }> = [];

    for (const p of chartData.points || []) {
      if (p.open == null || p.close == null || p.high == null || p.low == null) continue;

      const t: Time = isIntraday
        ? (Math.floor(p.timestamp / 1000) as UTCTimestamp)
        : (p.date.split(" ")[0]);

      const key = String(t);
      if (seenTimes.has(key)) continue;
      seenTimes.add(key);

      validCandles.push({
        time: t,
        open: Number(p.open),
        high: Number(p.high),
        low: Number(p.low),
        close: Number(p.close),
        volume: Number(p.volume || 0),
      });
    }

    validCandles.sort((a, b) => {
      if (typeof a.time === "number" && typeof b.time === "number") return a.time - b.time;
      return String(a.time).localeCompare(String(b.time));
    });

    if (validCandles.length > 0) {
      // 1. Volume Series
      const volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "",
      });
      volumeSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.8, bottom: 0 },
      });
      volumeSeries.setData(
        validCandles.map((d) => ({
          time: d.time,
          value: d.volume,
          color: d.close >= d.open ? "rgba(16, 185, 129, 0.45)" : "rgba(244, 63, 94, 0.45)",
        }))
      );

      // 2. Main Price Series
      if (chartType === "candlestick") {
        const candleSeries = chart.addSeries(CandlestickSeries, {
          upColor: "#10b981",
          downColor: "#f43f5e",
          borderVisible: false,
          wickUpColor: "#10b981",
          wickDownColor: "#f43f5e",
        });
        candleSeries.setData(
          validCandles.map(({ time, open, high, low, close }) => ({
            time,
            open,
            high,
            low,
            close,
          }))
        );
      } else {
        const areaSeries = chart.addSeries(AreaSeries, {
          topColor: "rgba(16, 185, 129, 0.4)",
          bottomColor: "rgba(16, 185, 129, 0.0)",
          lineColor: "#10b981",
          lineWidth: 2,
        });
        areaSeries.setData(
          validCandles.map(({ time, close }) => ({
            time,
            value: close,
          }))
        );
      }

      // 3. EMA 20 Overlay
      if (showEma) {
        const ema20Series = chart.addSeries(LineSeries, {
          color: "#38bdf8",
          lineWidth: 1,
          title: "EMA 20",
        });
        let prevEma = validCandles[0].close;
        const k = 2 / (20 + 1);
        const emaData = validCandles.map((d) => {
          prevEma = d.close * k + prevEma * (1 - k);
          return { time: d.time, value: Math.round(prevEma * 100) / 100 };
        });
        ema20Series.setData(emaData);
      }

      chart.timeScale().fitContent();
    }

    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
    };
  }, [chartData, chartType, showEma, symbol, activeRange]);

  const currency = chartData?.currency || (symbol.endsWith(".NS") || symbol.endsWith(".BO") ? "INR" : "USD");
  const isUp = (chartData?.changePercent ?? 0) >= 0;

  return (
    <div className="rounded-2xl border border-border bg-[#0b1120] p-4 sm:p-5 shadow-xl relative overflow-hidden">
      {/* Chart Top Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/80">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse self-center" />
          <span className="text-xs font-mono font-bold text-foreground uppercase tracking-wider">
            {symbol}
          </span>
          {chartData?.shortName && (
            <span className="text-xs text-muted-foreground truncate max-w-[200px]">
              {chartData.shortName}
            </span>
          )}

          {chartData?.currentPrice != null && (
            <div className="flex items-baseline gap-1.5 ml-1">
              <span className="text-base sm:text-lg font-mono font-bold text-foreground">
                {formatStockPrice(chartData.currentPrice, currency)}
              </span>
              {chartData.changePercent != null && (
                <span className={`text-xs font-mono font-semibold ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
                  {isUp ? "+" : ""}{formatPercent(chartData.changePercent)}
                </span>
              )}
            </div>
          )}

          {chartData?.high != null && chartData?.low != null && (
            <div className="hidden md:flex items-center gap-2 text-[11px] font-mono text-muted-foreground ml-2">
              <span>H: {formatStockPrice(chartData.high, currency)}</span>
              <span>L: {formatStockPrice(chartData.low, currency)}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Time Range Pills */}
          <div className="flex rounded-lg bg-muted/40 p-0.5 border border-border">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setActiveRange(r.id)}
                className={`px-2 py-0.5 rounded text-xs font-mono font-semibold transition-all ${
                  activeRange === r.id
                    ? "bg-emerald-500 text-black shadow-xs font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* Chart Type Toggle */}
          <div className="flex rounded-lg bg-muted/40 p-0.5 border border-border">
            <button
              type="button"
              onClick={() => setChartType("candlestick")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-all ${
                chartType === "candlestick"
                  ? "bg-emerald-500 text-black font-bold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <CandlestickChart className="h-3 w-3" />
              <span>Candles</span>
            </button>
            <button
              type="button"
              onClick={() => setChartType("area")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-all ${
                chartType === "area"
                  ? "bg-emerald-500 text-black font-bold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <BarChart2 className="h-3 w-3" />
              <span>Area</span>
            </button>
          </div>

          {/* EMA Overlay Toggle */}
          <button
            type="button"
            onClick={() => setShowEma(!showEma)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
              showEma
                ? "bg-sky-500/15 text-sky-400 border-sky-500/40"
                : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
            }`}
          >
            <TrendingUp className="h-3 w-3" />
            <span>EMA 20</span>
          </button>

          {/* Refresh button */}
          <button
            type="button"
            onClick={() => loadData(symbol, activeRange)}
            className="rounded-lg border border-border bg-muted/40 p-1.5 text-muted-foreground hover:text-foreground transition-colors"
            title="Refresh live candles"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin text-emerald-400" : ""}`} />
          </button>
        </div>
      </div>

      {/* Main Chart Canvas Area */}
      {loading && !chartData ? (
        <div className="flex h-[380px] w-full flex-col items-center justify-center space-y-2 text-xs text-muted-foreground">
          <RefreshCw className="h-6 w-6 animate-spin text-emerald-400" />
          <span>Fetching live exchange candles for {symbol}…</span>
        </div>
      ) : error ? (
        <div className="flex h-[380px] w-full flex-col items-center justify-center space-y-3 text-xs text-rose-400 p-4">
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 max-w-md text-center">
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => loadData(symbol, activeRange)}
            className="rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-2/80 transition-colors"
          >
            Retry
          </button>
        </div>
      ) : (
        <div ref={chartContainerRef} className="w-full mt-3 rounded-lg overflow-hidden min-h-[380px]" />
      )}

      {/* Footer Info */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground font-mono">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400 inline-block" /> Bullish Vol
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-400 inline-block" /> Bearish Vol
          </span>
          <span className="flex items-center gap-1 text-sky-400">
            <span className="h-0.5 w-3 bg-sky-400 inline-block" /> EMA 20
          </span>
        </div>
        <span>Live Exchange OHLCV • Scroll to Zoom • Drag to Pan</span>
      </div>
    </div>
  );
}

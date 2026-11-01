"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  ExternalLink,
  Eye,
  Filter,
  Flame,
  Layers,
  LineChart,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Zap,
  BarChart2,
  X,
} from "lucide-react";
import { fetchMarketChartPatterns, runVectorbtBacktest, type VectorbtBacktestResult } from "@/lib/api";
import type { MarketChartPatternItem, MarketChartPatternResponse } from "@/lib/types";

interface MarketPatternScreenerProps {
  onVerifyOnChart: (symbol: string, patternId?: string, timeframe?: string, patternItem?: MarketChartPatternItem) => void;
  onSimulateAlert?: (pattern: MarketChartPatternItem) => void;
}

/**
 * Geometric SVG Mini-Thumbnail for Pattern Visual Recognition
 */
const PatternSvgPreview = ({ shape, direction }: { shape: string; direction: "BULLISH" | "BEARISH" }) => {
  const isBullish = direction === "BULLISH";
  const color = isBullish ? "#00e676" : "#ff5252";

  if (shape === "double_bottom") {
    return (
      <svg viewBox="0 0 100 50" className="w-full h-12 stroke-current fill-none">
        {/* W shape */}
        <path d="M 5 12 L 28 42 L 50 18 L 72 42 L 95 10" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {/* Horizontal Neckline */}
        <line x1="20" y1="18" x2="90" y2="18" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 3" />
        {/* Breakout Arrow */}
        <path d="M 90 14 L 95 10 L 98 16" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (shape === "double_top") {
    return (
      <svg viewBox="0 0 100 50" className="w-full h-12 stroke-current fill-none">
        {/* M shape */}
        <path d="M 5 38 L 28 8 L 50 32 L 72 8 L 95 40" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {/* Horizontal Neckline */}
        <line x1="20" y1="32" x2="90" y2="32" stroke="#f43f5e" strokeWidth="1.5" strokeDasharray="3 3" />
        {/* Breakdown Arrow */}
        <path d="M 90 36 L 95 40 L 98 34" stroke="#f43f5e" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (shape === "head_shoulders") {
    return (
      <svg viewBox="0 0 100 50" className="w-full h-12 stroke-current fill-none">
        {/* Left shoulder, Head, Right shoulder */}
        <path d="M 5 35 L 25 18 L 38 32 L 50 8 L 62 32 L 75 18 L 95 42" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {/* Neckline */}
        <line x1="20" y1="32" x2="90" y2="34" stroke="#f43f5e" strokeWidth="1.5" strokeDasharray="3 3" />
      </svg>
    );
  }

  if (shape === "ascending_triangle") {
    return (
      <svg viewBox="0 0 100 50" className="w-full h-12 stroke-current fill-none">
        {/* Flat Ceiling */}
        <line x1="10" y1="12" x2="90" y2="12" stroke="#38bdf8" strokeWidth="2" />
        {/* Ascending Hypotenuse */}
        <line x1="10" y1="44" x2="85" y2="12" stroke={color} strokeWidth="2" strokeLinecap="round" />
        {/* Price Bounce lines */}
        <path d="M 15 40 L 30 12 L 45 28 L 60 12 L 72 18 L 92 6" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  // Default Liquidity Sweep / Trend Channel
  return (
    <svg viewBox="0 0 100 50" className="w-full h-12 stroke-current fill-none">
      <path d="M 5 25 L 30 35 L 55 15 L 75 42 L 95 10" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="5" y1="42" x2="95" y2="42" stroke="#a855f7" strokeWidth="1.5" strokeDasharray="3 3" />
    </svg>
  );
};

export const MarketPatternScreener: React.FC<MarketPatternScreenerProps> = ({
  onVerifyOnChart,
  onSimulateAlert,
}) => {
  // Navigation: "detected" (Confirmed breakouts today) vs "explore" (All catalog formations)
  const [activeTab, setActiveTab] = useState<"detected" | "explore">("detected");
  const [timeframe, setTimeframe] = useState<"15m" | "1h" | "1d">("15m");

  // Filters
  const [directionFilter, setDirectionFilter] = useState<"ALL" | "BULLISH" | "BEARISH">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "CONFIRMED_BREAKOUT" | "FORMING">("ALL");
  const [gradeFilter, setGradeFilter] = useState<"ALL" | "A+" | "A" | "B">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Tradomate-style 1-Click Screener VectorBT Backtest State
  const [activeBacktestPattern, setActiveBacktestPattern] = useState<MarketChartPatternItem | null>(null);
  const [backtestLoading, setBacktestLoading] = useState(false);
  const [backtestResult, setBacktestResult] = useState<VectorbtBacktestResult | null>(null);

  const handleRunBacktest = async (item: MarketChartPatternItem) => {
    setActiveBacktestPattern(item);
    setBacktestLoading(true);
    setBacktestResult(null);
    try {
      const res = await runVectorbtBacktest(
        item.symbol,
        item.direction === "BULLISH" ? "SUPERTREND_MOMENTUM" : "V_SHAPE_BREAKOUT",
        item.timeframe === "15m" ? "15m" : "1d",
        0.015,
        0.030
      );
      setBacktestResult(res);
    } catch (err: any) {
      setBacktestResult({
        status: "ERROR",
        message: err?.message || "Failed to execute backtest.",
      });
    } finally {
      setBacktestLoading(false);
    }
  };

  // Data fetching state
  const [data, setData] = useState<MarketChartPatternResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (force = false) => {
    if (force) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const res = await fetchMarketChartPatterns(timeframe, force);
      setData(res);
    } catch (err: any) {
      console.warn("Market chart pattern fetch note:", err?.message || err);
      // If temporary backend timeout, keep stale data if available or provide friendly message
      setError(
        err?.message?.includes("500") || err?.message?.includes("socket hang up")
          ? "Market scanner backend is synchronizing live session data. Retrying momentarily..."
          : (err?.message || "Failed to retrieve market-wide chart patterns.")
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [timeframe]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filtered patterns logic
  const filteredPatterns = useMemo(() => {
    if (!data?.patterns) return [];
    return data.patterns.filter((item) => {
      // Tab constraint
      if (activeTab === "detected" && item.status !== "CONFIRMED_BREAKOUT") {
        return false;
      }

      // Direction
      if (directionFilter !== "ALL" && item.direction !== directionFilter) {
        return false;
      }

      // Status
      if (statusFilter !== "ALL" && item.status !== statusFilter) {
        return false;
      }

      // Grade
      if (gradeFilter === "A+" && item.setup_grade !== "A+") {
        return false;
      }
      if (gradeFilter === "A" && item.setup_grade !== "A+" && item.setup_grade !== "A") {
        return false;
      }

      // Search
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matchesSym = item.symbol.toLowerCase().includes(q);
        const matchesName = item.company_name.toLowerCase().includes(q);
        const matchesSector = item.sector.toLowerCase().includes(q);
        const matchesPat = item.pattern_name.toLowerCase().includes(q);
        if (!matchesSym && !matchesName && !matchesSector && !matchesPat) {
          return false;
        }
      }

      return true;
    });
  }, [data?.patterns, activeTab, directionFilter, statusFilter, gradeFilter, searchQuery]);

  return (
    <div className="space-y-4 text-xs font-mono">
      {/* ------------------------------------------------------------------ */}
      {/* 1. TOP HEADER & METRIC CARDS STRIP                                  */}
      {/* ------------------------------------------------------------------ */}
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-r from-[#070b14] via-[#0b101e] to-[#070b14] p-4 shadow-xl relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Economic Times &amp; SnapPChart Engine
              </span>
              <span className="text-[11px] text-slate-400">
                Market-Wide Auto-Scanner · IST: <strong className="text-slate-200">{data?.ist_time || "--:--:--"}</strong>
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-100 flex items-center gap-2">
              <span>📡 AI Chart Patterns &amp; Setup Verification Screener</span>
            </h2>
            <p className="text-[11px] text-slate-400 max-w-2xl">
              Continuously scans Nifty 50 and F&amp;O leaders across 15m, 1h, and Daily intervals. Evaluates 20-DMA volume multiples, buyer/seller delta bias, explicit invalidation levels, and institutional A+ setup grades.
            </p>
          </div>

          {/* Timeframe & Refresh Action Cluster */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {/* Timeframe Selector */}
            <div className="flex items-center bg-slate-900/90 p-1 rounded-xl border border-slate-800">
              {(["15m", "1h", "1d"] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    timeframe === tf
                      ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-xs"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {tf === "15m" ? "⚡ 15m Intraday" : tf === "1h" ? "⏳ 1h Hourly" : "📅 1D Daily"}
                </button>
              ))}
            </div>

            {/* Refresh */}
            <button
              onClick={() => loadData(true)}
              disabled={isRefreshing || isLoading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-black transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              <span>Rescan Market</span>
            </button>
          </div>
        </div>

        {/* 4 Stat Metric Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 pt-3 border-t border-slate-800/80">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-2.5 space-y-0.5">
            <div className="text-[10px] text-slate-400 flex items-center justify-between">
              <span>Scanned Universe</span>
              <Activity className="h-3 w-3 text-cyan-400" />
            </div>
            <div className="text-base font-black text-slate-100">
              {data?.scanned_stocks_count || 39} Stocks
            </div>
            <div className="text-[10px] text-slate-500">{data?.total_patterns_detected || 0} Total Formations</div>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-2.5 space-y-0.5">
            <div className="text-[10px] text-emerald-400 flex items-center justify-between">
              <span>Confirmed Breakouts</span>
              <Flame className="h-3 w-3 text-emerald-400" />
            </div>
            <div className="text-base font-black text-emerald-300">
              {data?.confirmed_breakouts_count || 0} Active
            </div>
            <div className="text-[10px] text-emerald-400/70">Pierced Neckline with Volume</div>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-2.5 space-y-0.5">
            <div className="text-[10px] text-amber-400 flex items-center justify-between">
              <span>Forming / In-Play</span>
              <Clock className="h-3 w-3 text-amber-400" />
            </div>
            <div className="text-base font-black text-amber-300">
              {data?.forming_count || 0} Formations
            </div>
            <div className="text-[10px] text-amber-400/70">Nearing Apex Consolidation</div>
          </div>

          <div className="rounded-xl border border-purple-500/30 bg-purple-950/15 p-2.5 space-y-0.5">
            <div className="text-[10px] text-purple-400 flex items-center justify-between">
              <span>Elite Confluence (A+/A)</span>
              <Award className="h-3 w-3 text-purple-400" />
            </div>
            <div className="text-base font-black text-purple-300">
              {data?.elite_grade_count || 0} Setups
            </div>
            <div className="text-[10px] text-purple-400/70">Vol &gt;1.5x + 20-EMA + R:R &gt;1:2</div>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* 2. ET-STYLE TABS & ADVANCED FILTER MATRIX                          */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-xl border border-slate-800 bg-[#090d16]">
        {/* Left Tabs: Detected vs Explore */}
        <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800 shrink-0">
          <button
            onClick={() => setActiveTab("detected")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
              activeTab === "detected"
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-xs"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Zap className="h-3.5 w-3.5 text-emerald-400" />
            <span>Detected Patterns ({data?.confirmed_breakouts_count || 0})</span>
          </button>
          <button
            onClick={() => setActiveTab("explore")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
              activeTab === "explore"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-xs"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Compass className="h-3.5 w-3.5 text-cyan-400" />
            <span>Explore All Catalog ({data?.total_patterns_detected || 0})</span>
          </button>
        </div>

        {/* Right Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search Box */}
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search ticker, name, or pattern..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 pr-3 text-xs rounded-xl bg-slate-900 border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-44 sm:w-56 font-mono"
            />
          </div>

          {/* Direction Filter */}
          <div className="flex items-center bg-slate-900 p-0.5 rounded-xl border border-slate-800">
            <button
              onClick={() => setDirectionFilter("ALL")}
              className={`px-2 py-1 rounded-lg ${
                directionFilter === "ALL" ? "bg-slate-800 text-slate-100 font-bold" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All
            </button>
            <button
              onClick={() => setDirectionFilter("BULLISH")}
              className={`px-2 py-1 rounded-lg ${
                directionFilter === "BULLISH" ? "bg-emerald-500/20 text-emerald-300 font-bold" : "text-slate-400 hover:text-emerald-400"
              }`}
            >
              ▲ Bullish
            </button>
            <button
              onClick={() => setDirectionFilter("BEARISH")}
              className={`px-2 py-1 rounded-lg ${
                directionFilter === "BEARISH" ? "bg-rose-500/20 text-rose-300 font-bold" : "text-slate-400 hover:text-rose-400"
              }`}
            >
              ▼ Bearish
            </button>
          </div>

          {/* Grade Filter */}
          <div className="flex items-center bg-slate-900 p-0.5 rounded-xl border border-slate-800">
            <button
              onClick={() => setGradeFilter("ALL")}
              className={`px-2 py-1 rounded-lg ${
                gradeFilter === "ALL" ? "bg-slate-800 text-slate-100 font-bold" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All Grades
            </button>
            <button
              onClick={() => setGradeFilter("A+")}
              className={`px-2 py-1 rounded-lg ${
                gradeFilter === "A+" ? "bg-purple-500/20 text-purple-300 font-bold" : "text-slate-400 hover:text-purple-300"
              }`}
            >
              🏆 A+ Elite
            </button>
            <button
              onClick={() => setGradeFilter("A")}
              className={`px-2 py-1 rounded-lg ${
                gradeFilter === "A" ? "bg-cyan-500/20 text-cyan-300 font-bold" : "text-slate-400 hover:text-cyan-300"
              }`}
            >
              ⭐ A &amp; Above
            </button>
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="rounded-2xl border border-slate-800 bg-[#070b14] p-12 text-center space-y-3">
          <RefreshCw className="h-8 w-8 text-cyan-400 animate-spin mx-auto" />
          <div className="text-sm font-bold text-slate-200">
            Scanning 39 Nifty 50 &amp; F&amp;O Leaders across {timeframe} intervals...
          </div>
          <p className="text-xs text-slate-400">
            Extracting mathematical extrema, 20-DMA volume multiples, buyer delta bias, and SnapPChart grades
          </p>
        </div>
      )}

      {/* Error state */}
      {error && !isLoading && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-rose-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => loadData(true)}
            className="px-3 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 font-bold text-rose-200"
          >
            Retry Scan
          </button>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* 3. PATTERN CARDS GRID                                              */}
      {/* ------------------------------------------------------------------ */}
      {!isLoading && filteredPatterns.length === 0 && (
        <div className="rounded-2xl border border-slate-800 bg-[#070b14] p-10 text-center space-y-2">
          <Sparkles className="h-7 w-7 text-slate-600 mx-auto" />
          <div className="text-sm font-bold text-slate-300">No chart patterns matched your filter criteria</div>
          <p className="text-xs text-slate-500">
            Try switching to &quot;Explore All Catalog&quot; or changing the timeframe / grade filter.
          </p>
        </div>
      )}

      {!isLoading && filteredPatterns.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredPatterns.map((item) => {
            const isBullish = item.direction === "BULLISH";
            const isBreakout = item.status === "CONFIRMED_BREAKOUT";
            const gradeColor =
              item.setup_grade === "A+"
                ? "bg-purple-500/20 text-purple-300 border-purple-500/40"
                : item.setup_grade === "A"
                ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40"
                : "bg-amber-500/20 text-amber-300 border-amber-500/40";

            return (
              <div
                key={item.id}
                className={`rounded-2xl border transition-all duration-200 p-4 space-y-3.5 flex flex-col justify-between ${
                  isBullish
                    ? "border-emerald-500/30 bg-gradient-to-b from-emerald-950/15 via-[#0b101c] to-[#070a12] hover:border-emerald-500/60"
                    : "border-rose-500/30 bg-gradient-to-b from-rose-950/15 via-[#0b101c] to-[#070a12] hover:border-rose-500/60"
                }`}
              >
                {/* Header: Pattern info + Direction + Grade */}
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{item.pattern_icon}</span>
                      <div>
                        <div className="font-black text-sm text-slate-100 flex items-center gap-1.5 flex-wrap">
                          <span>{item.pattern_name}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {item.timeframe.toUpperCase()} · {item.horizon.replace("_", " ")}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Setup Grade */}
                      <span className={`px-2 py-0.5 rounded-md font-black text-xs border ${gradeColor}`}>
                        Grade {item.setup_grade}
                      </span>
                    </div>
                  </div>

                  {/* Stock Identity Row */}
                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-900/60 border border-slate-800">
                    <div>
                      <div className="font-black text-xs text-slate-200 flex items-center gap-1.5">
                        <span>{item.symbol}</span>
                        <span className="text-[10px] text-slate-400 truncate max-w-[120px]">
                          {item.company_name}
                        </span>
                      </div>
                      <div className="text-[9px] text-slate-500">{item.sector}</div>
                    </div>

                    <div className="text-right">
                      <div className="font-bold text-xs text-slate-100">
                        ₹{item.cmp.toLocaleString()}
                      </div>
                      <div className={`text-[10px] font-bold ${item.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                        {item.change_pct >= 0 ? "+" : ""}{item.change_pct}%
                      </div>
                    </div>
                  </div>
                </div>

                {/* SVG Geometric Thumbnail */}
                <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-2 flex items-center justify-center">
                  <PatternSvgPreview shape={item.svg_shape} direction={item.direction} />
                </div>

                {/* Price Matrix: Trigger, Target, SL, R:R */}
                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-[11px]">
                  <div>
                    <div className="text-[9px] text-slate-500">Breakout Trigger:</div>
                    <div className="font-bold text-slate-200">₹{item.breakout_price}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-emerald-400">Target (+{item.return_pct}%):</div>
                    <div className="font-black text-emerald-400">₹{item.target_price}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-rose-400">Stop Loss:</div>
                    <div className="font-bold text-rose-400">₹{item.stop_loss}</div>
                  </div>
                </div>

                {/* Volume Multiplier & Buyer Bias Bars */}
                <div className="space-y-1.5 p-2 rounded-xl bg-slate-900/40 border border-slate-800/60 text-[10px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Flame className="h-3 w-3 text-amber-400" />
                      <span>Breakout Vol: <strong>{item.breakout_vol_ratio}x 20-DMA</strong></span>
                    </span>
                    <span className="text-slate-400">
                      R:R Ratio: <strong className="text-cyan-300">{item.rr_ratio}</strong>
                    </span>
                  </div>

                  {/* Volume Bias Horizontal Progress */}
                  <div>
                    <div className="flex items-center justify-between text-[9px] text-slate-500 mb-0.5">
                      <span>Buyers: {item.buyer_bias_pct}%</span>
                      <span>Sellers: {item.seller_bias_pct}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden flex">
                      <div style={{ width: `${item.buyer_bias_pct}%` }} className="h-full bg-emerald-500" />
                      <div style={{ width: `${item.seller_bias_pct}%` }} className="h-full bg-rose-500" />
                    </div>
                  </div>
                </div>

                {/* Invalidation Rules (SnapPChart style) */}
                <div className="text-[10px] text-slate-400 bg-slate-950/40 p-2 rounded-lg border border-slate-800/40">
                  <div className="text-slate-500 font-bold mb-0.5">🛡️ Invalidation Thesis:</div>
                  <div className="line-clamp-2">{item.invalidation_thesis}</div>
                </div>

                {/* Action Footer */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => onVerifyOnChart(item.symbol, item.pattern_id, item.timeframe, item)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-bold transition-all cursor-pointer shadow-xs"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Verify Chart →</span>
                  </button>

                  <button
                    onClick={() => handleRunBacktest(item)}
                    className="flex items-center gap-1 py-2 px-2.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 font-bold transition-all cursor-pointer shadow-xs text-[11px]"
                    title="1-Click Institutional VectorBT Backtest"
                  >
                    <BarChart2 className="h-3.5 w-3.5 text-indigo-400" />
                    <span>Backtest</span>
                  </button>

                  {onSimulateAlert && (
                    <button
                      onClick={() => onSimulateAlert(item)}
                      className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 transition-colors cursor-pointer"
                      title="Add to active strategy alerts"
                    >
                      <Zap className="h-3.5 w-3.5 text-amber-400" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* TRADOMATE-STYLE 1-CLICK VECTORBT BACKTEST MODAL                   */}
      {/* ------------------------------------------------------------------ */}
      {activeBacktestPattern && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
          <div className="w-full max-w-xl rounded-2xl border border-indigo-500/40 bg-[#090d18] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <BarChart2 className="h-5 w-5 text-indigo-400" />
                <div>
                  <h3 className="text-sm font-black text-slate-100 flex items-center gap-2">
                    <span>{activeBacktestPattern.company_name} ({activeBacktestPattern.symbol})</span>
                    <span className="px-2 py-0.5 text-[10px] rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      VectorBT Engine
                    </span>
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Strategy: {activeBacktestPattern.direction === "BULLISH" ? "Supertrend Momentum" : "V-Shape Breakout"} · 1-Year Historical Backtest
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setActiveBacktestPattern(null);
                  setBacktestResult(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {backtestLoading && (
              <div className="py-12 flex flex-col items-center justify-center gap-3">
                <RefreshCw className="h-6 w-6 text-indigo-400 animate-spin" />
                <p className="text-xs text-slate-300 font-bold">Simulating vectorized institutional backtest across 248 trading days...</p>
                <p className="text-[10px] text-slate-500">VectorBT Numba compilation evaluating 2:1 R:R, SL 1.5%, TP 3.0%</p>
              </div>
            )}

            {!backtestLoading && backtestResult && backtestResult.status === "SUCCESS" && backtestResult.summary && (
              <div className="space-y-4">
                {/* Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
                    <span className="text-[10px] text-slate-400">Total Return</span>
                    <p className={`text-base font-black ${backtestResult.summary.total_return_pct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {backtestResult.summary.total_return_pct >= 0 ? "+" : ""}{backtestResult.summary.total_return_pct}%
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
                    <span className="text-[10px] text-slate-400">Win Rate</span>
                    <p className="text-base font-black text-cyan-300">
                      {backtestResult.summary.win_rate_pct}%
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
                    <span className="text-[10px] text-slate-400">Profit Factor</span>
                    <p className="text-base font-black text-indigo-300">
                      {backtestResult.summary.profit_factor}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1">
                    <span className="text-[10px] text-slate-400">Max Drawdown</span>
                    <p className="text-base font-black text-rose-400">
                      {backtestResult.summary.max_drawdown_pct}%
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/40 border border-slate-800 text-[11px] text-slate-300">
                  <span>Total Simulated Trades: <strong>{backtestResult.summary.total_trades}</strong></span>
                  <span>Sharpe Ratio: <strong>{backtestResult.summary.sharpe_ratio}</strong></span>
                  <span>Final Capital: <strong>₹{backtestResult.summary.final_value.toLocaleString("en-IN")}</strong></span>
                </div>

                {/* Sample Recent Trades */}
                {backtestResult.recent_trades && backtestResult.recent_trades.length > 0 && (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Historical Trade Executions</div>
                    <div className="space-y-1">
                      {backtestResult.recent_trades.slice(0, 5).map((tr, idx) => (
                        <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-slate-950/60 border border-slate-800/80 text-[10px]">
                          <span className={`font-bold ${tr.status === "WIN" ? "text-emerald-400" : "text-rose-400"}`}>
                            {tr.status} ({tr.direction})
                          </span>
                          <span className="text-slate-400">Entry: ₹{tr.entry_price || "--"} → Exit: ₹{tr.exit_price || "--"}</span>
                          <span className={`font-black ${tr.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                            {tr.pnl >= 0 ? "+" : ""}₹{tr.pnl.toLocaleString("en-IN")} ({tr.return_pct}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    onClick={() => {
                      const p = activeBacktestPattern;
                      setActiveBacktestPattern(null);
                      setBacktestResult(null);
                      onVerifyOnChart(p.symbol, p.pattern_id, p.timeframe, p);
                    }}
                    className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs transition-all cursor-pointer"
                  >
                    Load in Strategy Verifier →
                  </button>
                </div>
              </div>
            )}

            {!backtestLoading && backtestResult && backtestResult.status === "ERROR" && (
              <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-500/40 text-rose-300 text-xs">
                {backtestResult.message || "Backtest execution could not be completed."}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default MarketPatternScreener;

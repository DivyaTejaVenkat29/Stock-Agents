"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Flame,
  HelpCircle,
  Info,
  Layers,
  LineChart,
  Percent,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PageFilterBar from "@/components/filters/PageFilterBar";
import FilterPillGroup from "@/components/filters/FilterPillGroup";
import { getApiBase } from "@/lib/apiConfig";

interface ConsoleSummary {
  gross_realized_pnl: number;
  gross_profit: number;
  gross_loss: number;
  total_charges: number;
  net_realized_pnl: number;
  total_turnover: number;
  total_trades: number;
  closed_trades: number;
  winning_trades: number;
  losing_trades: number;
  win_rate_pct: number;
  profit_factor: number;
  avg_trade_pnl: number;
  avg_daily_pnl: number;
  max_drawdown: number;
  total_trading_days: number;
  profitable_days: number;
  loss_days: number;
  breakeven_days: number;
  profitable_days_pct: number;
  best_day: { date: string; pnl: number; trades: number } | null;
  worst_day: { date: string; pnl: number; trades: number } | null;
}

interface ChargesBreakdown {
  brokerage: number;
  stt_ctt: number;
  exchange_txn_charges: number;
  sebi_charges: number;
  stamp_duty: number;
  gst: number;
  total_charges: number;
}

interface DailyHeatmapDay {
  date: string;
  gross_pnl: number;
  charges: number;
  net_pnl: number;
  trades_count: number;
  wins: number;
  losses: number;
  win_rate_pct: number;
  turnover: number;
  is_profitable: boolean;
}

interface EquityPoint {
  date: string;
  daily_net_pnl: number;
  daily_gross_pnl: number;
  cumulative_net_pnl: number;
  cumulative_gross_pnl: number;
  trades_count: number;
}

interface StrategyMetrics {
  trades: number;
  wins: number;
  win_rate_pct: number;
  gross_pnl: number;
  charges: number;
  net_pnl: number;
}

interface StrategyBreakdown {
  v_shape: StrategyMetrics;
  news_sentiment: StrategyMetrics;
}

interface SymbolBreakdown {
  symbol: string;
  company_name: string;
  sector: string;
  trades_count: number;
  wins: number;
  losses: number;
  win_rate_pct: number;
  gross_pnl: number;
  charges: number;
  net_pnl: number;
  turnover: number;
  v_shape_trades?: number;
  news_trades?: number;
  primary_strategy?: string;
}

interface AvailableMonth {
  month: number;
  year: number;
  label: string;
  trades_count: number;
  net_pnl: number;
}

interface TradebookItem {
  id: number;
  trade_ref: string;
  date: string;
  time_ist: string;
  symbol: string;
  company_name: string;
  sector: string;
  segment: string;
  side: string;
  status: string;
  quantity: number;
  executed_entry: number;
  exit_price: number | null;
  stop_loss: number;
  take_profit: number;
  trailing_stop: number | null;
  turnover: number;
  gross_pnl: number;
  gross_pnl_pct: number;
  charges: {
    brokerage: number;
    stt_ctt: number;
    exchange_txn_charges: number;
    sebi_charges: number;
    stamp_duty: number;
    gst: number;
    total_charges: number;
  };
  net_pnl: number;
  is_win: boolean;
  exit_reason: string;
  holding_duration_mins: number;
  catalyst_headline: string | null;
  catalyst_sentiment: number;
  created_at: string;
  is_v_shape?: boolean;
  strategy_type?: string;
  strategy_label?: string;
}

export default function ZerodhaConsolePage() {
  const router = useRouter();
  const API_BASE = getApiBase();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter States
  const [segment, setSegment] = useState<"COMBINED" | "EQ_INTRADAY" | "EQ_DELIVERY">("COMBINED");
  const [selectedMonth, setSelectedMonth] = useState<{ month: number; year: number }>({
    month: 9,
    year: 2026,
  });
  const [selectedDayFilter, setSelectedDayFilter] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"calendar" | "tradebook" | "analytics">("calendar");

  // Strategy Separation Filters
  const [strategyFilter, setStrategyFilter] = useState<"ALL" | "V_SHAPE" | "NEWS">("ALL");
  const [symbolStrategyFilter, setSymbolStrategyFilter] = useState<"ALL" | "V_SHAPE" | "NEWS">("ALL");

  // Tradebook Table Filters
  const [tradeSearch, setTradeSearch] = useState("");
  const [sideFilter, setSideFilter] = useState<"ALL" | "BUY" | "SHORT">("ALL");
  const [outcomeFilter, setOutcomeFilter] = useState<"ALL" | "PROFIT" | "LOSS">("ALL");

  // Charges Modal
  const [showChargesModal, setShowChargesModal] = useState(false);

  // Overview Data
  const [summary, setSummary] = useState<ConsoleSummary | null>(null);
  const [strategyBreakdown, setStrategyBreakdown] = useState<StrategyBreakdown | null>(null);
  const [chargesBreakdown, setChargesBreakdown] = useState<ChargesBreakdown | null>(null);
  const [dailyHeatmap, setDailyHeatmap] = useState<DailyHeatmapDay[]>([]);
  const [equityCurve, setEquityCurve] = useState<EquityPoint[]>([]);
  const [symbolBreakdown, setSymbolBreakdown] = useState<SymbolBreakdown[]>([]);
  const [availableMonths, setAvailableMonths] = useState<AvailableMonth[]>([]);

  // Tradebook Data
  const [tradebook, setTradebook] = useState<TradebookItem[]>([]);
  const [tradebookLoading, setTradebookLoading] = useState(false);

  // Fetch Overview Data
  const fetchConsoleOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/console/overview?month=${selectedMonth.month}&year=${selectedMonth.year}&segment=${segment}`
      );
      if (!res.ok) throw new Error("Failed to fetch Zerodha Console overview");
      const data = await res.json();
      setSummary(data.summary);
      setStrategyBreakdown(data.strategy_breakdown || null);
      setChargesBreakdown(data.charges_breakdown);
      setDailyHeatmap(data.daily_heatmap || []);
      setEquityCurve(data.equity_curve || []);
      setSymbolBreakdown(data.symbol_breakdown || []);
      setAvailableMonths(data.available_months || []);
    } catch (err: any) {
      setError(err.message || "Failed to load Console data");
    } finally {
      setLoading(false);
    }
  };

  // Fetch Tradebook Data (Filtered by selectedDayFilter or general)
  const fetchTradebook = async () => {
    setTradebookLoading(true);
    try {
      let url = `${API_BASE}/api/console/tradebook?limit=300`;
      if (selectedDayFilter) {
        url += `&date=${selectedDayFilter}`;
      } else {
        url += `&from_date=${selectedMonth.year}-${String(selectedMonth.month).padStart(2, "0")}-01`;
        // Next month boundary or end
        const nextMonth = selectedMonth.month === 12 ? 1 : selectedMonth.month + 1;
        const nextYear = selectedMonth.month === 12 ? selectedMonth.year + 1 : selectedMonth.year;
        url += `&to_date=${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
      }

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setTradebook(data);
      }
    } catch {
      // ignore
    } finally {
      setTradebookLoading(false);
    }
  };

  useEffect(() => {
    fetchConsoleOverview();
  }, [selectedMonth, segment]);

  useEffect(() => {
    fetchTradebook();
  }, [selectedMonth, selectedDayFilter]);

  // Handle month change
  const handlePrevMonth = () => {
    setSelectedDayFilter(null);
    setSelectedMonth((prev) => {
      if (prev.month === 1) return { month: 12, year: prev.year - 1 };
      return { month: prev.month - 1, year: prev.year };
    });
  };

  const handleNextMonth = () => {
    setSelectedDayFilter(null);
    setSelectedMonth((prev) => {
      if (prev.month === 12) return { month: 1, year: prev.year + 1 };
      return { month: prev.month + 1, year: prev.year };
    });
  };

  // Filtered tradebook rows
  const filteredTrades = useMemo(() => {
    return tradebook.filter((t) => {
      if (strategyFilter === "V_SHAPE" && !t.is_v_shape) return false;
      if (strategyFilter === "NEWS" && t.is_v_shape) return false;
      if (sideFilter !== "ALL" && t.side !== sideFilter) return false;
      if (outcomeFilter === "PROFIT" && t.gross_pnl <= 0) return false;
      if (outcomeFilter === "LOSS" && t.gross_pnl >= 0) return false;
      if (tradeSearch.trim()) {
        const q = tradeSearch.toLowerCase();
        return (
          t.symbol.toLowerCase().includes(q) ||
          t.company_name.toLowerCase().includes(q) ||
          t.trade_ref.toLowerCase().includes(q) ||
          t.exit_reason.toLowerCase().includes(q) ||
          (t.strategy_label && t.strategy_label.toLowerCase().includes(q)) ||
          (t.catalyst_headline && t.catalyst_headline.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [tradebook, strategyFilter, sideFilter, outcomeFilter, tradeSearch]);

  // Filtered symbol breakdown
  const filteredSymbols = useMemo(() => {
    return symbolBreakdown.filter((s) => {
      if (symbolStrategyFilter === "V_SHAPE" && (s.v_shape_trades || 0) === 0) return false;
      if (symbolStrategyFilter === "NEWS" && (s.news_trades || 0) === 0) return false;
      return true;
    });
  }, [symbolBreakdown, symbolStrategyFilter]);

  // CSV Export handler
  const handleDownloadCSV = () => {
    const url = selectedDayFilter
      ? `${API_BASE}/api/console/export-csv?date=${selectedDayFilter}`
      : `${API_BASE}/api/console/export-csv`;
    window.open(url, "_blank");
  };

  // Calendar Grid Builder for the selected month
  const calendarDays = useMemo(() => {
    const { year, month } = selectedMonth;
    const firstDayIndex = new Date(year, month - 1, 1).getDay(); // 0 = Sun, 1 = Mon ...
    // Map to Mon = 0, Sun = 6
    const offset = firstDayIndex === 0 ? 6 : firstDayIndex - 1;
    const daysInMonth = new Date(year, month, 0).getDate();

    const days: Array<{
      dayNumber: number | null;
      dateStr: string | null;
      data: DailyHeatmapDay | null;
      isWeekend: boolean;
    }> = [];

    // Empty leading padding cells
    for (let i = 0; i < offset; i++) {
      days.push({ dayNumber: null, dateStr: null, data: null, isWeekend: false });
    }

    // Days in current month
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const dayOfWeek = new Date(year, month - 1, day).getDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const match = dailyHeatmap.find((d) => d.date === dateStr) || null;
      days.push({ dayNumber: day, dateStr, data: match, isWeekend });
    }

    return days;
  }, [selectedMonth, dailyHeatmap]);

  const monthLabel = useMemo(() => {
    const date = new Date(selectedMonth.year, selectedMonth.month - 1, 1);
    return date.toLocaleString("en-IN", { month: "long", year: "numeric" });
  }, [selectedMonth]);

  // Max cumulative PnL for chart scaling
  const maxCumNet = useMemo(() => {
    if (!equityCurve.length) return 1;
    const vals = equityCurve.map((e) => Math.abs(e.cumulative_net_pnl));
    return Math.max(...vals, 1000);
  }, [equityCurve]);

  return (
    <AppShell symbol="RELIANCE.NS" onSearch={(sym) => router.push(`/?symbol=${encodeURIComponent(sym)}`)}>
      <div className="space-y-6 pb-12">
        {/* =================================================================== */}
        {/* 🌟 1. Zerodha Console Header & Controls                             */}
        {/* =================================================================== */}
        <div className="rounded-2xl border border-border bg-gradient-to-r from-surface-1 via-surface-2/60 to-surface-1 p-5 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white font-black text-lg shadow-md shadow-blue-500/20">
                  Z
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-xl font-extrabold tracking-tight text-foreground">
                      Zerodha Console
                    </h1>
                    <span className="rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[11px] font-bold text-blue-400 font-mono">
                      P&L & TAX LEDGER
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Client ID: <span className="text-foreground font-mono font-bold">PAPER-AUTONOMOUS-AI</span> • Financial Year 2026-27 (NSE Equity)
                  </p>
                </div>
              </div>
            </div>

            {/* Segment Selector & Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex rounded-lg border border-border bg-surface-2 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSegment("COMBINED")}
                  className={`px-3 py-1.5 rounded-md transition-colors ${
                    segment === "COMBINED"
                      ? "bg-foreground text-background shadow-xs font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Combined
                </button>
                <button
                  type="button"
                  onClick={() => setSegment("EQ_INTRADAY")}
                  className={`px-3 py-1.5 rounded-md transition-colors ${
                    segment === "EQ_INTRADAY"
                      ? "bg-foreground text-background shadow-xs font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Equity Intraday (MIS)
                </button>
              </div>

              <button
                type="button"
                onClick={handleDownloadCSV}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 px-3 py-1.5 text-xs font-bold transition-colors shadow-xs"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Download Statement (CSV)</span>
              </button>

              <button
                type="button"
                onClick={fetchConsoleOverview}
                disabled={loading}
                className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 hover:bg-surface-3 px-3 py-1.5 text-xs font-semibold text-foreground transition-colors"
                title="Refresh Console"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>

          {/* Month & Preset Quick Bar */}
          <div className="mt-4 pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground font-semibold">Month:</span>
              <div className="flex items-center gap-1 bg-surface-2 border border-border rounded-lg px-1 py-0.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1 hover:bg-surface-3 rounded text-muted-foreground hover:text-foreground"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono font-bold text-foreground px-2">{monthLabel}</span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1 hover:bg-surface-3 rounded text-muted-foreground hover:text-foreground"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {availableMonths.map((m) => (
                <button
                  key={`${m.year}-${m.month}`}
                  type="button"
                  onClick={() => {
                    setSelectedDayFilter(null);
                    setSelectedMonth({ month: m.month, year: m.year });
                  }}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] transition-all ${
                    selectedMonth.month === m.month && selectedMonth.year === m.year
                      ? "bg-blue-600 text-white font-bold shadow-xs"
                      : "bg-surface-2 hover:bg-surface-3 text-muted-foreground border border-border/60"
                  }`}
                >
                  {m.label.split(" ")[0]} ({m.trades_count})
                </button>
              ))}
            </div>

            {selectedDayFilter && (
              <div className="flex items-center gap-2 bg-blue-500/10 border border-blue-500/30 px-2.5 py-1 rounded-lg text-blue-400 font-mono text-xs">
                <span>Filtered Day: <strong>{selectedDayFilter}</strong></span>
                <button
                  type="button"
                  onClick={() => setSelectedDayFilter(null)}
                  className="hover:text-blue-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* =================================================================== */}
        {/* 🌟 2. Zerodha KPI Metric Cards                                      */}
        {/* =================================================================== */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 font-mono">
          {/* Card 1: Gross Realized P&L */}
          <div className="rounded-xl border border-border bg-surface-1 p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Coins className="h-3.5 w-3.5 text-amber-400" /> Gross Realized P&L
              </span>
              <span className="text-[10px] text-muted-foreground">82 TRADES</span>
            </div>
            <div
              className={`text-2xl font-bold mt-2 ${
                (summary?.gross_realized_pnl || 0) >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {(summary?.gross_realized_pnl || 0) >= 0 ? "+" : ""}₹
              {(summary?.gross_realized_pnl || 0).toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1 flex items-center justify-between">
              <span className="text-emerald-400/90">
                Wins: +₹{(summary?.gross_profit || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
              </span>
              <span className="text-rose-400/90">
                Losses: -₹{(summary?.gross_loss || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
              </span>
            </div>
          </div>

          {/* Card 2: Regulatory Charges & Taxes */}
          <div className="rounded-xl border border-border bg-surface-1 p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Percent className="h-3.5 w-3.5 text-purple-400" /> Charges & Taxes
              </span>
              <button
                type="button"
                onClick={() => setShowChargesModal(true)}
                className="text-[10px] text-blue-400 hover:text-blue-300 underline font-bold"
              >
                Breakdown
              </button>
            </div>
            <div className="text-2xl font-bold mt-2 text-foreground">
              ₹
              {(summary?.total_charges || 0).toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1 flex items-center justify-between">
              <span>Brokerage: ₹{(chargesBreakdown?.brokerage || 0).toFixed(0)}</span>
              <span>STT: ₹{(chargesBreakdown?.stt_ctt || 0).toFixed(0)}</span>
              <span>GST: ₹{(chargesBreakdown?.gst || 0).toFixed(0)}</span>
            </div>
          </div>

          {/* Card 3: Net Realized P&L */}
          <div className="rounded-xl border border-border bg-gradient-to-br from-surface-1 via-surface-2 to-surface-1 p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <LineChart className="h-3.5 w-3.5 text-blue-400" /> Net Realized P&L
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  (summary?.net_realized_pnl || 0) >= 0
                    ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                    : "bg-rose-500/10 text-rose-400 border border-rose-500/30"
                }`}
              >
                POST-TAX
              </span>
            </div>
            <div
              className={`text-2xl font-bold mt-2 ${
                (summary?.net_realized_pnl || 0) >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {(summary?.net_realized_pnl || 0) >= 0 ? "+" : ""}₹
              {(summary?.net_realized_pnl || 0).toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Turnover: ₹{((summary?.total_turnover || 0) / 100000).toFixed(2)} Lakhs
            </div>
          </div>

          {/* Card 4: Win Ratio & Profit Factor */}
          <div className="rounded-xl border border-border bg-surface-1 p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" /> Trading Efficiency
              </span>
              <span className="text-[10px] font-bold text-cyan-400">
                PF: {summary?.profit_factor.toFixed(2) || "1.00"}
              </span>
            </div>
            <div className="text-2xl font-bold mt-2 text-foreground">
              {summary?.win_rate_pct.toFixed(1) || 0}%
              <span className="text-xs font-normal text-muted-foreground ml-1.5">
                ({summary?.winning_trades}W / {summary?.losing_trades}L)
              </span>
            </div>
            <div className="text-[11px] text-muted-foreground mt-1 flex items-center justify-between">
              <span>
                Days: {summary?.profitable_days} Green / {summary?.loss_days} Red
              </span>
              <span className="text-emerald-400">
                {summary?.profitable_days_pct.toFixed(0)}% Win Days
              </span>
            </div>
          </div>
        </div>

        {/* =================================================================== */}
        {/* 🌟 2.5 Strategy Separation: V-Shape Pattern vs News Sentiment      */}
        {/* =================================================================== */}
        {strategyBreakdown && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 font-mono">
            {/* V-Shape Pattern Orders Card */}
            <div
              className={`rounded-xl border p-4 transition-all ${
                strategyFilter === "V_SHAPE"
                  ? "border-amber-500/60 bg-amber-950/20 shadow-md shadow-amber-500/10"
                  : "border-border bg-surface-1 hover:border-amber-500/30"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
                    <Zap className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      Institutional Apex V-Shape Orders
                    </h4>
                    <p className="text-[10px] text-muted-foreground">Technical Neckline & Apex Bottom Reversals</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = strategyFilter === "V_SHAPE" ? "ALL" : "V_SHAPE";
                    setStrategyFilter(next);
                    if (next === "V_SHAPE") setActiveTab("tradebook");
                  }}
                  className={`text-[10px] font-bold px-2.5 py-1 rounded transition-all cursor-pointer ${
                    strategyFilter === "V_SHAPE"
                      ? "bg-amber-500 text-slate-950 shadow-xs"
                      : "bg-surface-2 text-amber-400 hover:bg-surface-3 border border-amber-500/30"
                  }`}
                >
                  {strategyFilter === "V_SHAPE" ? "✓ Showing V-Shape Only" : "Isolate V-Shape Orders"}
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-border/40 text-center">
                <div>
                  <div className="text-[10px] text-muted-foreground">Orders</div>
                  <div className="text-sm font-bold text-foreground">
                    {strategyBreakdown.v_shape.trades}
                    <span className="text-[10px] text-muted-foreground ml-1 font-normal">
                      ({strategyBreakdown.v_shape.wins}W)
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground">Win Rate</div>
                  <div className="text-sm font-bold text-foreground">
                    {strategyBreakdown.v_shape.win_rate_pct.toFixed(0)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground">Charges</div>
                  <div className="text-sm font-bold text-muted-foreground">
                    ₹{strategyBreakdown.v_shape.charges.toFixed(0)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground">Net P&L</div>
                  <div
                    className={`text-sm font-black ${
                      strategyBreakdown.v_shape.net_pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {strategyBreakdown.v_shape.net_pnl >= 0 ? "+" : ""}₹
                    {strategyBreakdown.v_shape.net_pnl.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>

            {/* News Sentiment Orders Card */}
            <div
              className={`rounded-xl border p-4 transition-all ${
                strategyFilter === "NEWS"
                  ? "border-sky-500/60 bg-sky-950/20 shadow-md shadow-sky-500/10"
                  : "border-border bg-surface-1 hover:border-sky-500/30"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      News Sentiment Catalyst Orders
                    </h4>
                    <p className="text-[10px] text-muted-foreground">NLP Catalyst Ingestion & LLM Alpha Signals</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = strategyFilter === "NEWS" ? "ALL" : "NEWS";
                    setStrategyFilter(next);
                    if (next === "NEWS") setActiveTab("tradebook");
                  }}
                  className={`text-[10px] font-bold px-2.5 py-1 rounded transition-all cursor-pointer ${
                    strategyFilter === "NEWS"
                      ? "bg-sky-500 text-slate-950 shadow-xs"
                      : "bg-surface-2 text-sky-400 hover:bg-surface-3 border border-sky-500/30"
                  }`}
                >
                  {strategyFilter === "NEWS" ? "✓ Showing News Only" : "Isolate News Orders"}
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-border/40 text-center">
                <div>
                  <div className="text-[10px] text-muted-foreground">Orders</div>
                  <div className="text-sm font-bold text-foreground">
                    {strategyBreakdown.news_sentiment.trades}
                    <span className="text-[10px] text-muted-foreground ml-1 font-normal">
                      ({strategyBreakdown.news_sentiment.wins}W)
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground">Win Rate</div>
                  <div className="text-sm font-bold text-foreground">
                    {strategyBreakdown.news_sentiment.win_rate_pct.toFixed(0)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground">Charges</div>
                  <div className="text-sm font-bold text-muted-foreground">
                    ₹{strategyBreakdown.news_sentiment.charges.toFixed(0)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-muted-foreground">Net P&L</div>
                  <div
                    className={`text-sm font-black ${
                      strategyBreakdown.news_sentiment.net_pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {strategyBreakdown.news_sentiment.net_pnl >= 0 ? "+" : ""}₹
                    {strategyBreakdown.news_sentiment.net_pnl.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* 🌟 3. Navigation Tabs (Calendar Heatmap, Tradebook, Analytics)     */}
        {/* =================================================================== */}
        <div className="flex items-center gap-1 border-b border-border text-xs font-medium overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("calendar")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 transition-all whitespace-nowrap ${
              activeTab === "calendar"
                ? "border-blue-500 text-blue-400 font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            <span>Daily P&L Calendar Heatmap</span>
            <span className="rounded-full bg-blue-500/20 text-blue-400 text-[10px] px-1.5 py-0.2">
              {dailyHeatmap.length} Days
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("tradebook")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 transition-all whitespace-nowrap ${
              activeTab === "tradebook"
                ? "border-blue-500 text-blue-400 font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Tradebook & Executed Orders</span>
            <span className="rounded-full bg-surface-3 text-foreground text-[10px] px-1.5 py-0.2">
              {tradebook.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("analytics")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 transition-all whitespace-nowrap ${
              activeTab === "analytics"
                ? "border-blue-500 text-blue-400 font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Equity Curve & Symbol Breakdown</span>
          </button>
        </div>

        {/* =================================================================== */}
        {/* 🌟 4. TAB 1: VISUAL P&L CALENDAR HEATMAP                            */}
        {/* =================================================================== */}
        {activeTab === "calendar" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-surface-1 p-5 space-y-4 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
                <div>
                  <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                    <CalendarIcon className="h-4 w-4 text-blue-400" />
                    <span>Monthly P&L Heatmap — {monthLabel}</span>
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Click on any trading day to inspect itemized executed trades and charges.
                  </p>
                </div>

                <div className="flex items-center gap-4 text-xs font-mono">
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-emerald-500/20 border border-emerald-500/40" />
                    <span className="text-muted-foreground">Profitable Day</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-rose-500/20 border border-rose-500/40" />
                    <span className="text-muted-foreground">Loss Day</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-surface-2 border border-border/40" />
                    <span className="text-muted-foreground">Holiday / Inactive</span>
                  </div>
                </div>
              </div>

              {/* Day of Week Header Grid */}
              <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-muted-foreground uppercase tracking-wider py-1 border-b border-border/40">
                <div>Mon</div>
                <div>Tue</div>
                <div>Wed</div>
                <div>Thu</div>
                <div>Fri</div>
                <div className="text-muted-foreground/50">Sat</div>
                <div className="text-muted-foreground/50">Sun</div>
              </div>

              {/* 7-Column Calendar Grid */}
              <div className="grid grid-cols-7 gap-2">
                {calendarDays.map((item, idx) => {
                  if (item.dayNumber === null) {
                    return (
                      <div
                        key={`empty-${idx}`}
                        className="h-24 sm:h-28 rounded-xl bg-surface-2/20 border border-transparent"
                      />
                    );
                  }

                  const hasTrades = item.data !== null;
                  const isProfitable = item.data ? item.data.net_pnl > 0 : false;
                  const isSelected = selectedDayFilter === item.dateStr;

                  return (
                    <div
                      key={item.dateStr}
                      onClick={() => {
                        if (hasTrades && item.dateStr) {
                          setSelectedDayFilter(selectedDayFilter === item.dateStr ? null : item.dateStr);
                        }
                      }}
                      className={`h-24 sm:h-28 rounded-xl p-2.5 flex flex-col justify-between transition-all relative select-none ${
                        item.isWeekend
                          ? "bg-surface-2/30 border border-border/30 opacity-60"
                          : hasTrades
                          ? isProfitable
                            ? "bg-emerald-950/20 hover:bg-emerald-950/40 border border-emerald-500/30 cursor-pointer shadow-xs"
                            : "bg-rose-950/20 hover:bg-rose-950/40 border border-rose-500/30 cursor-pointer shadow-xs"
                          : "bg-surface-2/40 border border-border/40"
                      } ${isSelected ? "ring-2 ring-blue-500 border-blue-400 bg-blue-950/30" : ""}`}
                    >
                      {/* Top row: Day number & Badge */}
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-xs font-mono font-bold ${
                            isSelected ? "text-blue-400" : "text-muted-foreground"
                          }`}
                        >
                          {item.dayNumber}
                        </span>
                        {item.data && (
                          <span
                            className={`text-[9px] font-mono font-bold px-1 rounded ${
                              isProfitable
                                ? "bg-emerald-500/20 text-emerald-400"
                                : "bg-rose-500/20 text-rose-400"
                            }`}
                          >
                            {item.data.trades_count}T
                          </span>
                        )}
                      </div>

                      {/* Middle row: P&L Value */}
                      {item.data ? (
                        <div className="font-mono text-center my-auto">
                          <div
                            className={`text-xs sm:text-sm font-extrabold ${
                              isProfitable ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {item.data.net_pnl >= 0 ? "+" : ""}₹
                            {item.data.net_pnl.toLocaleString("en-IN", {
                              maximumFractionDigits: 0,
                            })}
                          </div>
                          <div className="text-[10px] text-muted-foreground hidden sm:block">
                            {item.data.wins}W / {item.data.losses}L
                          </div>
                        </div>
                      ) : (
                        <div className="text-center text-[10px] text-muted-foreground/40 font-mono my-auto">
                          {item.isWeekend ? "Weekend" : "No Trades"}
                        </div>
                      )}

                      {/* Bottom indicator */}
                      {item.data && (
                        <div className="text-[9px] font-mono text-muted-foreground flex justify-between items-center pt-1 border-t border-border/30">
                          <span className="hidden sm:inline">Turnover</span>
                          <span>₹{(item.data.turnover / 1000).toFixed(0)}k</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick Filter Notification & Jump to Tradebook */}
            {selectedDayFilter && (
              <div className="rounded-xl border border-blue-500/40 bg-blue-500/10 p-3.5 flex items-center justify-between text-xs font-mono text-blue-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-blue-400" />
                  <span>
                    Viewing <strong>{tradebook.length} trades</strong> executed on <strong>{selectedDayFilter}</strong>.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("tradebook")}
                    className="rounded bg-blue-600 hover:bg-blue-500 text-white px-2.5 py-1 text-xs font-bold"
                  >
                    Open in Tradebook Tab
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDayFilter(null)}
                    className="hover:text-blue-100 underline text-xs"
                  >
                    Clear Filter
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =================================================================== */}
        {/* 🌟 5. TAB 2: TRADEBOOK (ITEMIZED EXECUTED ORDERS)                   */}
        {/* =================================================================== */}
        {(activeTab === "tradebook" || selectedDayFilter) && (
          <div className="rounded-2xl border border-border bg-surface-1 p-5 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-400" />
                  <span>Tradebook & Order Ledger</span>
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {selectedDayFilter ? `Filtered for ${selectedDayFilter}` : `All trades for ${monthLabel}`}
                </p>
              </div>

              {selectedDayFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedDayFilter(null)}
                  className="text-xs text-blue-400 hover:underline flex items-center gap-1"
                >
                  <X className="h-3 w-3" /> Clear Day Filter ({selectedDayFilter})
                </button>
              )}
            </div>

            {/* Page-Specific Filter Bar for Tradebook */}
            <PageFilterBar
              badgeCount={filteredTrades.length}
              badgeLabel={`of ${tradebook.length} trades`}
              searchValue={tradeSearch}
              onSearchChange={setTradeSearch}
              searchPlaceholder="Search symbol, company, trade ref, exit reason, strategy…"
              hasActiveFilters={Boolean(
                tradeSearch || sideFilter !== "ALL" || outcomeFilter !== "ALL" || strategyFilter !== "ALL"
              )}
              onResetFilters={() => {
                setTradeSearch("");
                setSideFilter("ALL");
                setOutcomeFilter("ALL");
                setStrategyFilter("ALL");
              }}
            >
              {/* Strategy Separation Filter Pills */}
              <FilterPillGroup
                options={[
                  { id: "ALL", label: "All Strategies" },
                  { id: "V_SHAPE", label: "⚡ V-Shape Pattern" },
                  { id: "NEWS", label: "📰 News Sentiment" },
                ]}
                selectedId={strategyFilter}
                onChange={(val) => setStrategyFilter(val as any)}
              />

              {/* Side Filter Pills */}
              <FilterPillGroup
                options={[
                  { id: "ALL", label: "All Sides" },
                  { id: "BUY", label: "BUY" },
                  { id: "SHORT", label: "SHORT" },
                ]}
                selectedId={sideFilter}
                onChange={(val) => setSideFilter(val as any)}
              />

              {/* Outcome Filter Pills */}
              <FilterPillGroup
                options={[
                  { id: "ALL", label: "All Outcomes" },
                  { id: "PROFIT", label: "Winners" },
                  { id: "LOSS", label: "Losers" },
                ]}
                selectedId={outcomeFilter}
                onChange={(val) => setOutcomeFilter(val as any)}
              />
            </PageFilterBar>

            {/* Tradebook Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-border/80 text-muted-foreground uppercase text-[10px] tracking-wider bg-surface-2/40">
                    <th className="py-2.5 px-3">Date & Time</th>
                    <th className="py-2.5 px-3">Symbol & Company</th>
                    <th className="py-2.5 px-3">Side</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Entry (₹)</th>
                    <th className="py-2.5 px-3 text-right">Exit (₹)</th>
                    <th className="py-2.5 px-3 text-right">Turnover</th>
                    <th className="py-2.5 px-3 text-right">Gross P&L</th>
                    <th className="py-2.5 px-3 text-right">Charges</th>
                    <th className="py-2.5 px-3 text-right">Net P&L</th>
                    <th className="py-2.5 px-3">Exit Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {tradebookLoading ? (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-muted-foreground">
                        Loading tradebook...
                      </td>
                    </tr>
                  ) : filteredTrades.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-muted-foreground">
                        No trades found matching your search.
                      </td>
                    </tr>
                  ) : (
                    filteredTrades.map((t) => (
                      <tr key={t.id} className="hover:bg-surface-2/40 transition-colors">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-foreground">{t.date}</div>
                          <div className="text-[10px] text-muted-foreground">{t.time_ist}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-foreground">{t.symbol}</span>
                            {t.is_v_shape ? (
                              <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.2 text-[9px] font-bold text-amber-400 flex items-center gap-0.5">
                                <Zap className="h-2.5 w-2.5" /> V-SHAPE
                              </span>
                            ) : (
                              <span className="rounded bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.2 text-[9px] font-medium text-sky-400 flex items-center gap-0.5">
                                📰 NEWS
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate max-w-[130px]">
                            {t.company_name}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              t.side === "BUY"
                                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                            }`}
                          >
                            {t.side}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-medium text-foreground">
                          {t.quantity}
                        </td>
                        <td className="py-2.5 px-3 text-right font-medium text-foreground">
                          ₹{t.executed_entry.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-medium text-foreground">
                          {t.exit_price ? `₹${t.exit_price.toFixed(2)}` : "—"}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground">
                          ₹{(t.turnover / 1000).toFixed(1)}k
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold ${
                            t.gross_pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {t.gross_pnl >= 0 ? "+" : ""}₹{t.gross_pnl.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground">
                          ₹{t.charges.total_charges.toFixed(2)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-extrabold ${
                            t.net_pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {t.net_pnl >= 0 ? "+" : ""}₹{t.net_pnl.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-muted-foreground truncate max-w-[150px]">
                          {t.exit_reason}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* 🌟 6. TAB 3: ANALYTICS & SYMBOL BREAKDOWN                           */}
        {/* =================================================================== */}
        {activeTab === "analytics" && (
          <div className="space-y-5">
            {/* Equity Curve */}
            <div className="rounded-2xl border border-border bg-surface-1 p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                    <LineChart className="h-4 w-4 text-blue-400" />
                    <span>Cumulative Net P&L Trajectory</span>
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Chronological equity progression across 12 trading sessions
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded border border-blue-500/30">
                  {equityCurve.length} SESSIONS
                </span>
              </div>

              {/* Visual Trajectory Bar Chart */}
              <div className="h-44 flex items-end gap-1.5 pt-4 pb-2 border-b border-border/40 overflow-x-auto">
                {equityCurve.map((pt, i) => {
                  const isPos = pt.cumulative_net_pnl >= 0;
                  const heightPct = Math.min(100, Math.max(10, (Math.abs(pt.cumulative_net_pnl) / maxCumNet) * 100));

                  return (
                    <div
                      key={pt.date}
                      className="flex-1 min-w-[32px] flex flex-col items-center justify-end h-full group relative"
                    >
                      {/* Tooltip */}
                      <div className="absolute -top-12 z-20 hidden group-hover:flex flex-col items-center bg-surface-3 border border-border p-1.5 rounded text-[10px] font-mono whitespace-nowrap shadow-lg">
                        <span className="font-bold text-foreground">{pt.date}</span>
                        <span className={isPos ? "text-emerald-400" : "text-rose-400"}>
                          Cum: ₹{pt.cumulative_net_pnl.toFixed(2)}
                        </span>
                        <span className="text-muted-foreground">Daily: ₹{pt.daily_net_pnl.toFixed(2)}</span>
                      </div>

                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t transition-all ${
                          isPos ? "bg-emerald-500/60 hover:bg-emerald-400" : "bg-rose-500/60 hover:bg-rose-400"
                        }`}
                      />
                      <span className="text-[9px] font-mono text-muted-foreground mt-1 rotate-45 origin-left">
                        {pt.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Symbol-wise Breakdown */}
            <div className="rounded-2xl border border-border bg-surface-1 p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-purple-400" />
                    <span>Symbol-Wise Performance Breakdown</span>
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Individual stock P&L contributions, win rates and charges
                  </p>
                </div>
                <span className="text-xs font-mono text-muted-foreground">
                  {symbolBreakdown.length} Unique Stocks Traded
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
                <FilterPillGroup
                  options={[
                    { id: "ALL", label: `All Stocks (${symbolBreakdown.length})` },
                    {
                      id: "V_SHAPE",
                      label: `⚡ V-Shape Pattern (${symbolBreakdown.filter((s) => (s.v_shape_trades || 0) > 0).length})`,
                    },
                    {
                      id: "NEWS",
                      label: `📰 News Catalysts (${symbolBreakdown.filter((s) => (s.news_trades || 0) > 0).length})`,
                    },
                  ]}
                  selectedId={symbolStrategyFilter}
                  onChange={(val) => setSymbolStrategyFilter(val as any)}
                />

                <span className="text-xs font-mono text-muted-foreground">
                  Showing {filteredSymbols.length} of {symbolBreakdown.length} Stocks
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border/80 text-muted-foreground uppercase text-[10px] tracking-wider bg-surface-2/40">
                      <th className="py-2 px-3">Symbol</th>
                      <th className="py-2 px-3">Company & Sector</th>
                      <th className="py-2 px-3 text-right">Trades & Strategy Mix</th>
                      <th className="py-2 px-3 text-right">Win Rate</th>
                      <th className="py-2 px-3 text-right">Turnover</th>
                      <th className="py-2 px-3 text-right">Gross P&L</th>
                      <th className="py-2 px-3 text-right">Charges</th>
                      <th className="py-2 px-3 text-right">Net P&L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {filteredSymbols.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-muted-foreground">
                          No stocks found for the selected strategy filter.
                        </td>
                      </tr>
                    ) : (
                      filteredSymbols.map((s) => (
                        <tr key={s.symbol} className="hover:bg-surface-2/40 transition-colors">
                          <td className="py-2.5 px-3 font-bold text-foreground">{s.symbol}</td>
                          <td className="py-2.5 px-3">
                            <div className="text-foreground">{s.company_name}</div>
                            <div className="text-[10px] text-muted-foreground">{s.sector}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="text-foreground font-medium">
                              {s.trades_count} ({s.wins}W / {s.losses}L)
                            </div>
                            <div className="text-[10px] flex items-center justify-end gap-1 mt-0.5">
                              {(s.v_shape_trades || 0) > 0 && (
                                <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1 py-0.2 text-[9px] font-bold text-amber-400">
                                  ⚡ {s.v_shape_trades} V-Shape
                                </span>
                              )}
                              {(s.news_trades || 0) > 0 && (
                                <span className="rounded bg-sky-500/10 border border-sky-500/20 px-1 py-0.2 text-[9px] font-medium text-sky-400">
                                  📰 {s.news_trades} News
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-foreground">
                            {s.win_rate_pct.toFixed(0)}%
                          </td>
                          <td className="py-2.5 px-3 text-right text-muted-foreground">
                            ₹{(s.turnover / 100000).toFixed(2)}L
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-bold ${
                              s.gross_pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {s.gross_pnl >= 0 ? "+" : ""}₹{s.gross_pnl.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-muted-foreground">
                            ₹{s.charges.toFixed(2)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-extrabold ${
                              s.net_pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {s.net_pnl >= 0 ? "+" : ""}₹{s.net_pnl.toFixed(2)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* 🌟 7. ZERODHA CHARGES BREAKDOWN MODAL                               */}
        {/* =================================================================== */}
        {showChargesModal && chargesBreakdown && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-xs p-4">
            <div className="w-full max-w-lg rounded-2xl border border-border bg-surface-1 p-6 space-y-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Percent className="h-5 w-5 text-purple-400" />
                  <h3 className="text-base font-bold text-foreground">
                    Zerodha Regulatory Charges & Taxes Ledger
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowChargesModal(false)}
                  className="rounded-lg p-1 text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="divide-y divide-border/50 text-xs font-mono">
                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-foreground">Brokerage</div>
                    <div className="text-[10px] text-muted-foreground">Flat ₹20 / executed order (or 0.03%)</div>
                  </div>
                  <span className="font-bold text-foreground">₹{chargesBreakdown.brokerage.toFixed(2)}</span>
                </div>

                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-foreground">STT / CTT</div>
                    <div className="text-[10px] text-muted-foreground">0.025% on intraday sell turnover</div>
                  </div>
                  <span className="font-bold text-foreground">₹{chargesBreakdown.stt_ctt.toFixed(2)}</span>
                </div>

                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-foreground">Exchange Txn Charges</div>
                    <div className="text-[10px] text-muted-foreground">NSE charges 0.00325% on total turnover</div>
                  </div>
                  <span className="font-bold text-foreground">
                    ₹{chargesBreakdown.exchange_txn_charges.toFixed(2)}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-foreground">GST (18%)</div>
                    <div className="text-[10px] text-muted-foreground">18% on (Brokerage + Txn Charges + SEBI)</div>
                  </div>
                  <span className="font-bold text-foreground">₹{chargesBreakdown.gst.toFixed(2)}</span>
                </div>

                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-foreground">SEBI Turnover Charges</div>
                    <div className="text-[10px] text-muted-foreground">₹10 per crore (0.0001% of turnover)</div>
                  </div>
                  <span className="font-bold text-foreground">₹{chargesBreakdown.sebi_charges.toFixed(2)}</span>
                </div>

                <div className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-foreground">Stamp Duty</div>
                    <div className="text-[10px] text-muted-foreground">0.003% on buy side turnover</div>
                  </div>
                  <span className="font-bold text-foreground">₹{chargesBreakdown.stamp_duty.toFixed(2)}</span>
                </div>

                <div className="py-3 flex items-center justify-between text-sm font-bold bg-surface-2/60 px-3 rounded-lg mt-2">
                  <span className="text-foreground">Total Taxes & Levies</span>
                  <span className="text-purple-400 font-extrabold">
                    ₹{chargesBreakdown.total_charges.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="pt-2 text-right">
                <button
                  type="button"
                  onClick={() => setShowChargesModal(false)}
                  className="rounded-lg bg-foreground px-4 py-1.5 text-xs font-bold text-background hover:opacity-90"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

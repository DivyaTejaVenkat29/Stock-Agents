"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bot,
  Brain,
  CheckCircle2,
  Clock,
  Coins,
  Cpu,
  Database,
  Download,
  Flame,
  Globe2,
  Layers,
  LineChart,
  Play,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const API_BASE = "http://localhost:5000";

interface SchedulerStatus {
  status: string;
  timezone: string;
  active_jobs_count: number;
  db_engine: string;
  mysql_host: string;
  mysql_database: string;
  jobs: Array<{
    id: string;
    name: string;
    next_run_time: string | null;
  }>;
}

interface LivePosition {
  id: number;
  trade_ref: string;
  symbol: string;
  side: string;
  status: string;
  quantity: number;
  allocated_capital: number;
  entry_price: number;
  current_price: number;
  day_open: number;
  day_high: number;
  day_low: number;
  day_volume: number;
  day_change: number;
  day_change_pct: number;
  stop_loss: number;
  take_profit: number;
  trailing_stop: number | null;
  dist_sl_pct: number;
  dist_tp_pct: number;
  range_progress_pct: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
  decision_action: string;
  decision_rationale?: string;
  decision_confidence_pct?: number;
  entry_time: string | null;
  created_at: string | null;
}

interface LivePositionsPayload {
  total_open_positions: number;
  total_allocated_capital: number;
  total_unrealized_pnl: number;
  total_unrealized_pnl_pct: number;
  server_time: string;
  positions: LivePosition[];
}

interface TradeItem {
  id: number;
  trade_ref: string;
  symbol: string;
  side: string;
  status: string;
  quantity: number;
  allocated_capital: number;
  planned_entry: number;
  executed_entry: number | null;
  stop_loss: number;
  take_profit: number;
  trailing_stop: number | null;
  decision_action?: string;
  decision_rationale?: string;
  decision_confidence_pct?: number;
  decision_updated_at?: string;
  exit_price: number | null;
  exit_reason: string | null;
  realized_pnl: number;
  realized_pnl_pct: number;
  holding_duration_mins: number;
  news_event_id?: number | null;
  entry_time: string | null;
  exit_time: string | null;
  created_at: string | null;
}

interface NewsItem {
  id: number;
  source: string;
  headline: string;
  summary: string;
  symbol: string;
  company_name: string;
  sector: string;
  sentiment_score: number;
  conviction: string;
  confidence_pct: number;
  reasoning: string;
  trade_action: string;
  created_at: string;
}

interface FeedbackItem {
  id: number;
  symbol: string;
  headline: string;
  predicted_action: string;
  predicted_sentiment: number;
  actual_return_pct: number;
  reward_score: number;
  outcome_label: string;
  dpo_chosen: string;
  dpo_rejected: string;
  realized_pnl: number;
  trade_ref: string | null;
  created_at: string | null;
}

interface EvaluationReport {
  evaluation_date?: string;
  total_trades?: number;
  winning_trades?: number;
  losing_trades?: number;
  win_rate_pct?: number;
  total_pnl?: number;
  total_pnl_pct?: number;
  gross_profit?: number;
  gross_loss?: number;
  profit_factor?: number;
  max_drawdown_pct?: number;
  sentiment_accuracy_pct?: number;
  report_markdown?: string;
  message?: string;
}

function formatTradeDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const raw = dateStr.endsWith("Z") || dateStr.includes("+") ? dateStr : `${dateStr}Z`;
    const d = new Date(raw);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }) + " IST";
  } catch {
    return "—";
  }
}

function isIndianMarketOpen(): boolean {
  try {
    const now = new Date();
    // Convert to IST (+5:30)
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const ist = new Date(utc + 3600000 * 5.5);
    const day = ist.getDay(); // 0 = Sun, 6 = Sat
    if (day === 0 || day === 6) return false;
    const minutes = ist.getHours() * 60 + ist.getMinutes();
    return minutes >= 9 * 60 + 15 && minutes <= 15 * 60 + 30; // 09:15 to 15:30 IST
  } catch {
    return false;
  }
}

export default function TradingAgentsDashboardPage() {
  const router = useRouter();
  const [status, setStatus] = useState<SchedulerStatus | null>(null);
  const [livePositions, setLivePositions] = useState<LivePositionsPayload | null>(null);
  const [trades, setTrades] = useState<TradeItem[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [activeTab, setActiveTab] = useState<"positions" | "trades" | "news" | "feedback" | "report">("positions");
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [marketOpen, setMarketOpen] = useState<boolean>(false);
  const [streamActive, setStreamActive] = useState<boolean>(false);
  const [lastTickTime, setLastTickTime] = useState<Date>(new Date());
  const [error, setError] = useState<string | null>(null);
  const [newsFilter, setNewsFilter] = useState<"ALL" | "ACTIONABLE" | "BUY" | "SHORT" | "AVOID">("ALL");
  const [newsSearch, setNewsSearch] = useState("");
  const [feedbackFilter, setFeedbackFilter] = useState<"ALL" | "POSITIVE" | "NEGATIVE">("ALL");
  const [feedbackSearch, setFeedbackSearch] = useState("");

  // Initialize market open & stream state on mount
  useEffect(() => {
    const isOpen = isIndianMarketOpen();
    setMarketOpen(isOpen);
    setStreamActive(isOpen); // Auto-active ONLY during 09:15 to 15:30 IST
  }, []);

  // Fast Real-Time Live Ticks Poller (Runs only during market hours 09:15 - 15:30 IST or user forced)
  const fetchLivePositionsOnly = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/trading-agents/live-positions`);
      if (res.ok) {
        const data: LivePositionsPayload = await res.json();
        setLivePositions(data);
        setLastTickTime(new Date());
      }
    } catch {
      // Background poll silently retries
    }
  };

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [statusRes, positionsRes, tradesRes, newsRes, feedbackRes, reportRes] =
        await Promise.allSettled([
          fetch(`${API_BASE}/api/trading-agents/status`).then((r) => r.json()),
          fetch(`${API_BASE}/api/trading-agents/live-positions`).then((r) => r.json()),
          fetch(`${API_BASE}/api/trading-agents/trades?limit=50`).then((r) => r.json()),
          fetch(`${API_BASE}/api/trading-agents/news?limit=150`).then((r) => r.json()),
          fetch(`${API_BASE}/api/trading-agents/feedback?limit=500`).then((r) => r.json()),
          fetch(`${API_BASE}/api/trading-agents/evaluation/latest`).then((r) => r.json()),
        ]);

      if (statusRes.status === "fulfilled") setStatus(statusRes.value);
      if (positionsRes.status === "fulfilled") setLivePositions(positionsRes.value);
      if (tradesRes.status === "fulfilled") setTrades(tradesRes.value);
      if (newsRes.status === "fulfilled") setNews(newsRes.value);
      if (feedbackRes.status === "fulfilled") setFeedback(feedbackRes.value);
      if (reportRes.status === "fulfilled") setReport(reportRes.value);
    } catch (e: any) {
      setError(e.message || "Failed to load trading agents dashboard");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [activeTab]);

  // Continuous 3-second live price streaming loop + periodic 15s news/trades auto-sync
  const tickCounter = useRef(0);
  useEffect(() => {
    if (!streamActive) return;
    const interval = setInterval(() => {
      const isOpen = isIndianMarketOpen();
      setMarketOpen(isOpen);
      // Auto stop after 15:30 IST
      if (!isOpen) {
        setStreamActive(false);
        return;
      }
      fetchLivePositionsOnly();

      // Every 15 seconds (5 ticks), also refresh news & trades in the background
      tickCounter.current += 1;
      if (tickCounter.current % 5 === 0) {
        Promise.allSettled([
          fetch(`${API_BASE}/api/trading-agents/news?limit=150`).then((r) => r.json()),
          fetch(`${API_BASE}/api/trading-agents/trades?limit=50`).then((r) => r.json()),
          fetch(`${API_BASE}/api/trading-agents/feedback?limit=500`).then((r) => r.json()),
        ]).then(([nRes, tRes, fRes]) => {
          if (nRes.status === "fulfilled") setNews(nRes.value);
          if (tRes.status === "fulfilled") setTrades(tRes.value);
          if (fRes.status === "fulfilled") setFeedback(fRes.value);
        });
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [streamActive]);

  const handleRunSimulation = async () => {
    setSimulating(true);
    try {
      const res = await fetch(`${API_BASE}/api/trading-agents/simulate`, { method: "POST" });
      if (res.ok) {
        await fetchDashboardData();
      }
    } catch (e: any) {
      alert(`Simulation error: ${e.message}`);
    } finally {
      setSimulating(false);
    }
  };

  const initialVirtualCapital = 1000000.0; // ₹10,00,000 INR
  const totalInvested = livePositions?.total_allocated_capital || 0.0;
  const floatingUnrealizedPnl = livePositions?.total_unrealized_pnl || 0.0;
  const floatingUnrealizedPnlPct = livePositions?.total_unrealized_pnl_pct || 0.0;
  const availableCashMargin = Math.max(0, initialVirtualCapital - totalInvested);

  const closedTrades = trades.filter((t) => ["SOLD_OFF", "TARGET_HIT", "STOP_LOSS_HIT", "TRAILING_STOP_HIT", "SQUARE_OFF", "CLOSED"].includes(t.status));
  const winningTrades = closedTrades.filter((t) => t.realized_pnl > 0);
  const totalRealizedPnl = closedTrades.reduce((acc, t) => acc + (t.realized_pnl || 0), 0);
  const winRate = closedTrades.length > 0 ? (winningTrades.length / closedTrades.length) * 100 : 0;

  return (
    <AppShell symbol="RELIANCE.NS" onSearch={(sym) => router.push(`/?symbol=${encodeURIComponent(sym)}`)}>
      <div className="space-y-5 font-sans">
        {/* Top Header & Quick Actions */}
        <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <Bot className="h-6 w-6 text-cyan-400" />
                <span>Autonomous Multi-Agent Paper-Trading System</span>
              </h1>
              <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-mono font-bold text-cyan-400">
                MySQL 8.0 Live
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Autonomous 4-agent ecosystem for Pre-Market News Ingestion, 2:1 R:R Order Sizing, Real-time Tick Monitoring & Continuous DPO Fine-Tuning
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Live Streaming Toggle */}
            <button
              type="button"
              onClick={() => setStreamActive(!streamActive)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${streamActive
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400 shadow-xs"
                  : "border-border bg-surface-2 text-muted-foreground"
                }`}
            >
              <Radio className={`h-3.5 w-3.5 ${streamActive ? "animate-pulse text-emerald-400" : ""}`} />
              <span>{streamActive ? "Live Stream (3s)" : marketOpen ? "Stream Paused" : "Market Closed (Paused)"}</span>
            </button>

            <button
              type="button"
              onClick={fetchDashboardData}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-3 transition-all"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh MySQL</span>
            </button>

            <button
              type="button"
              onClick={handleRunSimulation}
              disabled={simulating}
              className="flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold px-3.5 py-1.5 text-xs transition-all shadow-xs"
            >
              <Play className={`h-3.5 w-3.5 fill-current ${simulating ? "animate-pulse" : ""}`} />
              <span>{simulating ? "Simulating Ticks..." : "Trigger Full Day Sim"}</span>
            </button>
          </div>
        </div>

        {/* 🌟 Zerodha Kite / Groww Style Live Portfolio Banner */}
        <div className="rounded-xl border border-border/80 bg-gradient-to-r from-surface-1 via-surface-2/70 to-surface-1 p-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-border/60 pb-3 mb-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Coins className="h-4 w-4 text-amber-400" /> Virtual Portfolio Live Terminal
              </span>
              {marketOpen ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                  MARKET OPEN • STREAMING (3s)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                  <span>🌙</span>
                  MARKET CLOSED (15:30 IST CLOSE)
                </span>
              )}
            </div>
            <div className="text-[11px] text-muted-foreground font-mono">
              Last tick update: <span className="text-foreground">{lastTickTime.toLocaleTimeString()}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 font-mono">
            <div>
              <div className="text-[11px] text-muted-foreground">Virtual Capital</div>
              <div className="text-base font-bold text-foreground mt-0.5">
                ₹{initialVirtualCapital.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] text-muted-foreground">Base allocation</div>
            </div>

            <div>
              <div className="text-[11px] text-muted-foreground">Invested Capital</div>
              <div className="text-base font-bold text-foreground mt-0.5">
                ₹{totalInvested.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] text-cyan-400">
                {livePositions?.positions.length || 0} Open Positions
              </div>
            </div>

            <div>
              <div className="text-[11px] text-muted-foreground">Cash Available</div>
              <div className="text-base font-bold text-foreground mt-0.5">
                ₹{availableCashMargin.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] text-muted-foreground">Free margin</div>
            </div>

            <div>
              <div className="text-[11px] text-muted-foreground">Floating Unrealized P&L</div>
              <div className={`text-base font-bold mt-0.5 flex items-center gap-1 ${floatingUnrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}>
                {floatingUnrealizedPnl >= 0 ? (
                  <TrendingUp className="h-4 w-4" />
                ) : (
                  <TrendingDown className="h-4 w-4" />
                )}
                <span>
                  {floatingUnrealizedPnl >= 0 ? "+" : ""}₹{floatingUnrealizedPnl.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                </span>
                <span className="text-xs">({floatingUnrealizedPnlPct >= 0 ? "+" : ""}{floatingUnrealizedPnlPct.toFixed(2)}%)</span>
              </div>
              <div className="text-[10px] text-muted-foreground">Mark-to-market live</div>
            </div>

            <div>
              <div className="text-[11px] text-muted-foreground">Total Realized P&L</div>
              <div className={`text-base font-bold mt-0.5 ${totalRealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}>
                {totalRealizedPnl >= 0 ? "+" : ""}₹{totalRealizedPnl.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] text-muted-foreground">
                Win rate: <span className="text-foreground font-bold">{winRate.toFixed(1)}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Real-Time Daemon Status Bar */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5" /> Scheduler State
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                ACTIVE
              </span>
            </div>
            <div className="mt-2 text-lg font-bold font-mono text-foreground">
              APScheduler Daemon
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              Timezone: <span className="text-foreground font-mono">Asia/Kolkata (IST)</span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface-1 p-3.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-amber-400" /> Database Backend
              </span>
              <span className="text-[10px] font-mono text-emerald-400 font-bold">CONNECTED</span>
            </div>
            <div className="mt-2 text-lg font-bold font-mono text-foreground">
              stock_trading_db
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              MySQL @ <span className="text-foreground font-mono">localhost:3306</span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface-1 p-3.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Globe2 className="h-3.5 w-3.5 text-cyan-400" /> Catalysts Scraped
              </span>
              <span className="text-[10px] font-mono text-cyan-400 font-bold">MYSQL SAVED</span>
            </div>
            <div className="mt-2 text-lg font-bold font-mono text-foreground">
              {news.length} News Events
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              Tied to trades for <span className="text-foreground font-mono">DPO Fine-Tuning</span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface-1 p-3.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Brain className="h-3.5 w-3.5 text-purple-400" /> DPO Training Dataset
              </span>
              <span className="text-[10px] font-mono text-purple-400 font-bold">READY</span>
            </div>
            <div className="mt-2 text-lg font-bold font-mono text-foreground">
              {feedback.length} Paired Samples
            </div>
            <div className="text-[11px] text-muted-foreground mt-0.5">
              Saved to: <span className="text-foreground font-mono">feedback_dataset.jsonl</span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-border text-xs font-medium overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("positions")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 transition-all whitespace-nowrap ${activeTab === "positions"
                ? "border-cyan-400 text-cyan-400 font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Live Open Positions ({livePositions?.positions.length || 0})</span>
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("trades")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 transition-all whitespace-nowrap ${activeTab === "trades"
                ? "border-cyan-400 text-cyan-400 font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
          >
            <Coins className="h-3.5 w-3.5" />
            <span>All Trades Log ({trades.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("news")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 transition-all whitespace-nowrap ${activeTab === "news"
                ? "border-cyan-400 text-cyan-400 font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
          >
            <Globe2 className="h-3.5 w-3.5" />
            <span>Scraped News & Catalysts ({news.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("feedback")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 transition-all whitespace-nowrap ${activeTab === "feedback"
                ? "border-purple-400 text-purple-400 font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
          >
            <Brain className="h-3.5 w-3.5 text-purple-400" />
            <span>AI Fine-Tuning Dataset ({feedback.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("report")}
            className={`flex items-center gap-2 border-b-2 px-3 py-2 transition-all whitespace-nowrap ${activeTab === "report"
                ? "border-cyan-400 text-cyan-400 font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
          >
            <LineChart className="h-3.5 w-3.5" />
            <span>Daily Executive Report</span>
          </button>
        </div>

        {/* TAB 1: ⚡ Zerodha-Style Live Open Positions & Real-Time Ticker Monitor */}
        {activeTab === "positions" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-surface-1 overflow-hidden">
              <div className="p-3 border-b border-border/80 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-foreground">Real-Time Open Positions Monitor</span>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    {livePositions?.positions.length || 0} active positions
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono">
                  <span className="flex items-center gap-1 text-emerald-400 font-sans font-semibold">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                    Auto-polling every 3s
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto terminal-scroll">
                <table className="w-full text-left text-xs border-collapse font-sans">
                  <thead>
                    <tr className="border-b border-border/70 bg-surface-2/60 text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="py-2.5 px-3">Stock Symbol</th>
                      <th className="py-2.5 px-3">Side & Qty</th>
                      <th className="py-2.5 px-3 text-right">Avg Entry</th>
                      <th className="py-2.5 px-3 text-right">Live Price (₹)</th>
                      <th className="py-2.5 px-3 text-center">Day Range [L - H]</th>
                      <th className="py-2.5 px-3 text-right">SL (-1.5%)</th>
                      <th className="py-2.5 px-3 text-right">TP (+3.0%)</th>
                      <th className="py-2.5 px-3 text-right">Unrealized P&L</th>
                      <th className="py-2.5 px-3">Agent 3 Dynamic Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40 font-mono">
                    {(!livePositions || livePositions.positions.length === 0) ? (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-muted-foreground font-sans">
                          <div className="flex flex-col items-center gap-2">
                            <Activity className="h-8 w-8 text-muted-foreground/50 animate-pulse" />
                            <span>No open positions at this moment.</span>
                            <span className="text-[11px] text-muted-foreground">
                              Agent 1 & Agent 2 trigger virtual orders during pre-market (08:30–09:00 AM IST) or click &quot;Trigger Full Day Sim&quot; above.
                            </span>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      livePositions.positions.map((p) => {
                        const isPending = p.status === "PENDING" || p.decision_action === "PENDING_OPEN";
                        const isProfit = !isPending && p.unrealized_pnl > 0;
                        const isLoss = !isPending && p.unrealized_pnl < 0;
                        const isHold = p.decision_action === "HOLD_FOR_NEXT";
                        const isSell = p.decision_action === "SELL_OFF";

                        return (
                          <tr key={p.trade_ref} className="hover:bg-surface-2/40 transition-colors">
                            {/* Stock Symbol */}
                            <td className="py-3 px-3">
                              <div className="flex flex-col">
                                <span className="font-bold text-foreground text-sm">{p.symbol}</span>
                                <span className="text-[10px] text-muted-foreground font-mono">{p.trade_ref}</span>
                              </div>
                            </td>

                            {/* Side & Qty */}
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${p.side === "BUY"
                                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                      : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                                    }`}
                                >
                                  {p.side}
                                </span>
                                <span className="text-foreground font-semibold font-mono text-xs">{p.quantity} shares</span>
                              </div>
                            </td>

                            {/* Avg Entry */}
                            <td className="py-3 px-3 text-right text-foreground font-semibold">
                              <div>₹{p.entry_price.toFixed(2)}</div>
                              {isPending && <div className="text-[9px] text-muted-foreground font-sans">Planned Ref</div>}
                            </td>

                            {/* Live Price with Tick Movement */}
                            <td className="py-3 px-3 text-right">
                              <div className="flex flex-col items-end">
                                <span className="font-bold text-sm text-foreground flex items-center gap-1">
                                  ₹{p.current_price.toFixed(2)}
                                </span>
                                <span className={`text-[10px] font-semibold ${p.day_change_pct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                  {p.day_change_pct >= 0 ? "+" : ""}{p.day_change_pct.toFixed(2)}% today
                                </span>
                              </div>
                            </td>

                            {/* Day Range Visual Progress Bar */}
                            <td className="py-3 px-3 min-w-[140px]">
                              <div className="flex flex-col gap-1 text-[10px] text-muted-foreground">
                                <div className="flex justify-between font-mono">
                                  <span>L: ₹{p.day_low.toFixed(1)}</span>
                                  <span>H: ₹{p.day_high.toFixed(1)}</span>
                                </div>
                                <div className="h-1.5 w-full bg-surface-3 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${isProfit ? "bg-emerald-400" : isLoss ? "bg-rose-400" : "bg-cyan-400"}`}
                                    style={{ width: `${Math.max(5, Math.min(100, p.range_progress_pct))}%` }}
                                  />
                                </div>
                              </div>
                            </td>

                            {/* Stop-Loss */}
                            <td className="py-3 px-3 text-right text-rose-400">
                              <div>₹{p.stop_loss.toFixed(2)}</div>
                              <div className="text-[10px] text-muted-foreground">{p.dist_sl_pct.toFixed(1)}% buffer</div>
                            </td>

                            {/* Take-Profit */}
                            <td className="py-3 px-3 text-right text-emerald-400">
                              <div>₹{p.take_profit.toFixed(2)}</div>
                              <div className="text-[10px] text-muted-foreground">{p.dist_tp_pct.toFixed(1)}% away</div>
                            </td>

                            {/* Live Floating P&L */}
                            <td className="py-3 px-3 text-right font-bold text-sm">
                              {isPending ? (
                                <div>
                                  <div className="text-muted-foreground font-mono text-xs">₹0.00</div>
                                  <div className="text-[10px] text-purple-400 font-sans font-semibold">Staged (Pending)</div>
                                </div>
                              ) : (
                                <div>
                                  <div className={isProfit ? "text-emerald-400" : isLoss ? "text-rose-400" : "text-muted-foreground"}>
                                    {isProfit ? "+" : ""}₹{p.unrealized_pnl.toFixed(2)}
                                  </div>
                                  <div className={`text-[10px] ${isProfit ? "text-emerald-400" : isLoss ? "text-rose-400" : "text-muted-foreground"}`}>
                                    ({p.unrealized_pnl_pct >= 0 ? "+" : ""}{p.unrealized_pnl_pct.toFixed(2)}%)
                                  </div>
                                </div>
                              )}
                            </td>

                            {/* Agent 3 Dynamic Decision */}
                            <td className="py-3 px-3 font-sans">
                              <div className="flex flex-col gap-0.5 max-w-[240px]">
                                {isPending ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold w-fit bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                    ⏳ PENDING (09:15 OPEN)
                                  </span>
                                ) : (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold w-fit ${isHold
                                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-xs"
                                        : isSell
                                          ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                                          : "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30"
                                      }`}
                                  >
                                    {isHold ? "🟢 HOLD FOR NEXT" : isSell ? "🔴 SELL OFF" : "⚡ MONITORING"}
                                    {p.decision_confidence_pct ? ` (${p.decision_confidence_pct.toFixed(0)}%)` : ""}
                                  </span>
                                )}
                                {p.decision_rationale && (
                                  <span className="text-[10px] text-muted-foreground truncate" title={p.decision_rationale}>
                                    {p.decision_rationale}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Virtual Trades Table (Full History) */}
        {activeTab === "trades" && (
          <div className="rounded-xl border border-border bg-surface-1 overflow-hidden">
            <div className="p-3 border-b border-border/80 flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">MySQL Trades Log (`stock_trading_db.trades`)</span>
              <span className="text-[11px] text-muted-foreground font-mono">{trades.length} records</span>
            </div>

            <div className="overflow-x-auto terminal-scroll">
              <table className="w-full text-left text-xs border-collapse font-sans">
                <thead>
                  <tr className="border-b border-border/70 bg-surface-2/60 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="py-2.5 px-3">Trade Ref</th>
                    <th className="py-2.5 px-3">Stock</th>
                    <th className="py-2.5 px-3">Side</th>
                    <th className="py-2.5 px-3">Order Placed Date</th>
                    <th className="py-2.5 px-3">Sell-Off Date</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Entry</th>
                    <th className="py-2.5 px-3 text-right">Exit</th>
                    <th className="py-2.5 px-3 text-right">SL (1.5%)</th>
                    <th className="py-2.5 px-3 text-right">TP (3.0%)</th>
                    <th className="py-2.5 px-3">Agent 3 Decision</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Realized P&L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40 font-mono">
                  {trades.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="py-8 text-center text-muted-foreground font-sans">
                        No virtual trades logged yet. Click &quot;Trigger Full Day Sim&quot; above.
                      </td>
                    </tr>
                  ) : (
                    trades.map((t) => {
                      const isProfit = (t.realized_pnl || 0) > 0;
                      const isLoss = (t.realized_pnl || 0) < 0;
                      const isHold = t.decision_action === "HOLD_FOR_NEXT";
                      const isSell = t.decision_action === "SELL_OFF";
                      const isClosed = ["SOLD_OFF", "TARGET_HIT", "STOP_LOSS_HIT", "TRAILING_STOP_HIT", "SQUARE_OFF", "CLOSED"].includes(t.status);

                      return (
                        <tr key={t.trade_ref} className="hover:bg-surface-2/40 transition-colors">
                          <td className="py-2.5 px-3 text-muted-foreground text-[11px]">{t.trade_ref}</td>
                          <td className="py-2.5 px-3 font-bold text-foreground">{t.symbol}</td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${t.side === "BUY"
                                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                  : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                                }`}
                            >
                              {t.side}
                            </span>
                          </td>

                          {/* Order Placed Date & Time */}
                          <td className="py-2.5 px-3 text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                            {formatTradeDateTime(t.entry_time || (t as any).created_at)}
                          </td>

                          {/* Sell-Off Date & Time */}
                          <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                            {t.exit_time ? (
                              <span className="text-foreground">{formatTradeDateTime(t.exit_time)}</span>
                            ) : isClosed ? (
                              <span className="text-muted-foreground">{formatTradeDateTime(t.entry_time || (t as any).created_at)}</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-sans font-semibold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                                🟢 Active (Holding)
                              </span>
                            )}
                          </td>

                          <td className="py-2.5 px-3 text-right text-foreground">{t.quantity}</td>
                          <td className="py-2.5 px-3 text-right text-foreground">₹{t.executed_entry?.toFixed(2) ?? t.planned_entry.toFixed(2)}</td>
                          <td className="py-2.5 px-3 text-right text-foreground">{t.exit_price ? `₹${t.exit_price.toFixed(2)}` : "—"}</td>
                          <td className="py-2.5 px-3 text-right text-rose-400">₹{t.stop_loss.toFixed(2)}</td>
                          <td className="py-2.5 px-3 text-right text-emerald-400">₹{t.take_profit.toFixed(2)}</td>

                          {/* Agent 3 Dynamic Decision Column */}
                          <td className="py-2.5 px-3 font-sans">
                            <div className="flex flex-col gap-0.5 max-w-[220px]">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold w-fit ${isHold
                                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-xs"
                                    : isSell
                                      ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                                      : "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30"
                                  }`}
                              >
                                {isHold ? "🟢 HOLD FOR NEXT" : isSell ? "🔴 SELL OFF" : "⚡ MONITORING"}
                                {t.decision_confidence_pct ? ` (${t.decision_confidence_pct.toFixed(0)}%)` : ""}
                              </span>
                              {t.decision_rationale && (
                                <span className="text-[10px] text-muted-foreground truncate" title={t.decision_rationale}>
                                  {t.decision_rationale}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 font-sans">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-surface-3 text-foreground border border-border">
                              {t.status}
                            </span>
                          </td>
                          <td className={`py-2.5 px-3 text-right font-bold ${isProfit ? "text-emerald-400" : isLoss ? "text-rose-400" : "text-muted-foreground"}`}>
                            {t.realized_pnl ? (isProfit ? `+₹${t.realized_pnl.toFixed(2)}` : `-₹${Math.abs(t.realized_pnl).toFixed(2)}`) : "₹0.00"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: Scraped News & Catalysts (Stored in MySQL) */}
        {activeTab === "news" && (() => {
          const actionableCount = news.filter((n) => ["BUY", "SHORT"].includes(n.trade_action)).length;
          const buyCount = news.filter((n) => n.trade_action === "BUY").length;
          const shortCount = news.filter((n) => n.trade_action === "SHORT").length;
          const avoidCount = news.filter((n) => n.trade_action === "AVOID").length;

          const filteredNews = news.filter((n) => {
            if (newsFilter === "ACTIONABLE" && !["BUY", "SHORT"].includes(n.trade_action)) return false;
            if (newsFilter === "BUY" && n.trade_action !== "BUY") return false;
            if (newsFilter === "SHORT" && n.trade_action !== "SHORT") return false;
            if (newsFilter === "AVOID" && n.trade_action !== "AVOID") return false;
            if (newsSearch.trim()) {
              const q = newsSearch.toLowerCase();
              return (
                n.symbol.toLowerCase().includes(q) ||
                n.headline.toLowerCase().includes(q) ||
                (n.company_name && n.company_name.toLowerCase().includes(q)) ||
                (n.reasoning && n.reasoning.toLowerCase().includes(q))
              );
            }
            return true;
          });

          return (
            <div className="rounded-xl border border-border bg-surface-1 overflow-hidden space-y-0">
              {/* Header & Filter Controls */}
              <div className="p-3 border-b border-border/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-surface-2/30">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => setNewsFilter("ACTIONABLE")}
                    className={`px-2.5 py-1 rounded text-xs font-bold transition-colors ${
                      newsFilter === "ACTIONABLE"
                        ? "bg-cyan-500 text-black shadow-xs"
                        : "bg-surface-3 text-muted-foreground hover:text-foreground border border-border/70"
                    }`}
                  >
                    🔥 Actionable Catalysts ({actionableCount})
                  </button>
                  <button
                    onClick={() => setNewsFilter("ALL")}
                    className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                      newsFilter === "ALL"
                        ? "bg-foreground text-background shadow-xs font-bold"
                        : "bg-surface-3 text-muted-foreground hover:text-foreground border border-border/70"
                    }`}
                  >
                    All Articles ({news.length})
                  </button>
                  <button
                    onClick={() => setNewsFilter("BUY")}
                    className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                      newsFilter === "BUY"
                        ? "bg-emerald-500 text-black font-bold"
                        : "bg-surface-3 text-emerald-400 hover:bg-emerald-500/10 border border-emerald-500/30"
                    }`}
                  >
                    🟢 BUY ({buyCount})
                  </button>
                  <button
                    onClick={() => setNewsFilter("SHORT")}
                    className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                      newsFilter === "SHORT"
                        ? "bg-rose-500 text-white font-bold"
                        : "bg-surface-3 text-rose-400 hover:bg-rose-500/10 border border-rose-500/30"
                    }`}
                  >
                    🔴 SHORT ({shortCount})
                  </button>
                  <button
                    onClick={() => setNewsFilter("AVOID")}
                    className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                      newsFilter === "AVOID"
                        ? "bg-surface-3 text-foreground font-bold border border-border"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    ⚪ AVOID ({avoidCount})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Search stock symbol, keyword..."
                    value={newsSearch}
                    onChange={(e) => setNewsSearch(e.target.value)}
                    className="w-full sm:w-64 rounded bg-surface-3 px-2.5 py-1 text-xs text-foreground placeholder:text-muted-foreground border border-border focus:outline-hidden focus:border-cyan-500"
                  />
                  {newsSearch && (
                    <button
                      onClick={() => setNewsSearch("")}
                      className="text-xs text-muted-foreground hover:text-foreground px-1"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* News Articles List */}
              <div className="divide-y divide-border/40 max-h-[700px] overflow-y-auto terminal-scroll">
                {filteredNews.length === 0 ? (
                  <div className="p-8 text-center text-xs text-muted-foreground">
                    No news items matched your filter. Click &quot;All Articles&quot; or clear the search.
                  </div>
                ) : (
                  filteredNews.map((n) => {
                    const linkedTrade = trades.find((t) => t.news_event_id === n.id);
                    const isActionable = ["BUY", "SHORT"].includes(n.trade_action);

                    return (
                      <div key={n.id} className={`p-3.5 transition-colors space-y-2 ${isActionable ? "bg-cyan-500/[0.03] hover:bg-cyan-500/[0.07]" : "hover:bg-surface-2/40"}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-xs text-foreground font-mono">{n.symbol}</span>
                              {n.company_name && <span className="text-[10px] text-muted-foreground">({n.company_name})</span>}
                              <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                                {n.source}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono">
                                {formatTradeDateTime(n.created_at)}
                              </span>
                              {linkedTrade && (
                                <span className="inline-flex items-center gap-1 rounded bg-cyan-500/15 border border-cyan-500/30 px-1.5 py-0.2 text-[9px] font-bold text-cyan-400 font-mono">
                                  🎯 ORDER CREATED ({linkedTrade.side} {linkedTrade.quantity}x @ ₹{linkedTrade.executed_entry || linkedTrade.planned_entry})
                                </span>
                              )}
                            </div>
                            <h4 className="text-xs font-medium text-foreground leading-snug">{n.headline}</h4>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 font-mono text-xs">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${n.trade_action === "BUY"
                                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-xs"
                                  : n.trade_action === "SHORT"
                                    ? "bg-rose-500/15 text-rose-400 border border-rose-500/30 shadow-xs"
                                    : "bg-surface-3 text-muted-foreground border border-border"
                                }`}
                            >
                              {n.trade_action}
                            </span>
                            <span className={`font-bold ${n.sentiment_score >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                              {n.sentiment_score >= 0 ? "+" : ""}{n.sentiment_score.toFixed(2)}
                            </span>
                          </div>
                        </div>

                        <div className="rounded bg-surface-2/70 p-2 text-[11px] text-muted-foreground border border-border/50">
                          <span className="font-bold text-foreground">Catalyst Rationale: </span>
                          {n.reasoning}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}

        {/* TAB 4: 🧠 AI Fine-Tuning Dataset & News Catalyst Outcome Linkage */}
        {activeTab === "feedback" && (() => {
          const posCount = feedback.filter((item) => (item.reward_score || 0) > 0).length;
          const negCount = feedback.filter((item) => (item.reward_score || 0) <= 0).length;

          const filteredFeedback = feedback.filter((item) => {
            const isPos = (item.reward_score || 0) > 0;
            if (feedbackFilter === "POSITIVE" && !isPos) return false;
            if (feedbackFilter === "NEGATIVE" && isPos) return false;
            if (feedbackSearch.trim()) {
              const q = feedbackSearch.toLowerCase();
              return (
                item.symbol.toLowerCase().includes(q) ||
                item.headline.toLowerCase().includes(q) ||
                (item.outcome_label && item.outcome_label.toLowerCase().includes(q)) ||
                (item.dpo_chosen && item.dpo_chosen.toLowerCase().includes(q)) ||
                (item.dpo_rejected && item.dpo_rejected.toLowerCase().includes(q))
              );
            }
            return true;
          });

          return (
            <div className="space-y-4">
              <div className="rounded-xl border border-purple-500/30 bg-purple-500/5 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Brain className="h-5 w-5 text-purple-400" />
                    <span className="text-sm font-bold text-foreground">Automated DPO & SFT Fine-Tuning Pipeline</span>
                  </div>
                  <span className="text-xs font-mono font-bold text-purple-400 bg-purple-500/10 px-2.5 py-1 rounded border border-purple-500/30">
                    {feedback.length} Compiled Pairs in MySQL
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Every news article stored in MySQL is paired with the resulting trade and actual market outcome. Agent 4 computes reward scores (+1.0 for profits, -1.0 for false breakouts) to generate Direct Preference Optimization (DPO) chosen/rejected pairs so the LLM continuously improves at Dalal Street catalyst trading.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-surface-1 overflow-hidden space-y-0">
                {/* Filter Controls Toolbar */}
                <div className="p-3 border-b border-border/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-surface-2/30">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => setFeedbackFilter("ALL")}
                      className={`px-2.5 py-1 rounded text-xs font-bold transition-colors ${
                        feedbackFilter === "ALL"
                          ? "bg-foreground text-background shadow-xs font-bold"
                          : "bg-surface-3 text-muted-foreground hover:text-foreground border border-border/70"
                      }`}
                    >
                      All Pairs ({feedback.length})
                    </button>
                    <button
                      onClick={() => setFeedbackFilter("POSITIVE")}
                      className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                        feedbackFilter === "POSITIVE"
                          ? "bg-emerald-500 text-black font-bold shadow-xs"
                          : "bg-surface-3 text-emerald-400 hover:bg-emerald-500/10 border border-emerald-500/30"
                      }`}
                    >
                      🟢 Positive Reward / Wins ({posCount})
                    </button>
                    <button
                      onClick={() => setFeedbackFilter("NEGATIVE")}
                      className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                        feedbackFilter === "NEGATIVE"
                          ? "bg-rose-500 text-white font-bold shadow-xs"
                          : "bg-surface-3 text-rose-400 hover:bg-rose-500/10 border border-rose-500/30"
                      }`}
                    >
                      🔴 Negative Reward / False Breakouts ({negCount})
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Search stock symbol, DPO text..."
                      value={feedbackSearch}
                      onChange={(e) => setFeedbackSearch(e.target.value)}
                      className="w-full sm:w-64 rounded bg-surface-3 px-2.5 py-1 text-xs text-foreground placeholder:text-muted-foreground border border-border focus:outline-hidden focus:border-purple-500"
                    />
                    {feedbackSearch && (
                      <button
                        onClick={() => setFeedbackSearch("")}
                        className="text-xs text-muted-foreground hover:text-foreground px-1"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {/* Training Dataset Items */}
                <div className="divide-y divide-border/40 max-h-[700px] overflow-y-auto terminal-scroll">
                  {filteredFeedback.length === 0 ? (
                    <div className="p-8 text-center text-xs text-muted-foreground">
                      No fine-tuning pairs matched your filter. Click &quot;All Pairs&quot; or clear the search.
                    </div>
                  ) : (
                    filteredFeedback.map((item) => (
                      <div key={item.id} className="p-3.5 hover:bg-surface-2/40 transition-colors space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-foreground font-mono">{item.symbol}</span>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${item.reward_score > 0
                                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                  : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                                }`}>
                                {item.outcome_label}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono">{item.trade_ref}</span>
                            </div>
                            <h4 className="text-xs font-medium text-foreground mt-1">&quot;{item.headline}&quot;</h4>
                          </div>

                          <div className="text-right font-mono shrink-0">
                            <div className={`text-xs font-bold ${item.reward_score > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                              Reward: {item.reward_score > 0 ? "+1.0" : "-1.0"}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              Return: {item.actual_return_pct >= 0 ? "+" : ""}{item.actual_return_pct.toFixed(2)}%
                            </div>
                          </div>
                        </div>

                        {/* DPO Chosen vs Rejected Trajectory */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                          <div className="rounded bg-emerald-500/5 p-2 border border-emerald-500/20 text-emerald-300">
                            <span className="font-bold text-emerald-400">✓ DPO Chosen Trajectory: </span>
                            {item.dpo_chosen}
                          </div>
                          <div className="rounded bg-rose-500/5 p-2 border border-rose-500/20 text-rose-300">
                            <span className="font-bold text-rose-400">✗ DPO Rejected Trajectory: </span>
                            {item.dpo_rejected}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB 5: Daily Executive Markdown Report */}
        {activeTab === "report" && (
          <div className="rounded-xl border border-border bg-surface-1 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <LineChart className="h-4 w-4 text-cyan-400" />
                  <span>Agent 4 Post-Market Performance & Audit Report</span>
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Generated automatically at 16:00 IST post-market close
                </p>
              </div>
              {report?.win_rate_pct !== undefined && (
                <div className="flex items-center gap-3 font-mono text-xs">
                  <span className="text-muted-foreground">
                    Win Rate: <span className="font-bold text-foreground">{report.win_rate_pct}%</span>
                  </span>
                  <span className="text-muted-foreground">
                    Total P&L: <span className={`font-bold ${report.total_pnl && report.total_pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      ₹{report.total_pnl?.toFixed(2)}
                    </span>
                  </span>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border/80 bg-surface-2/40 p-6 overflow-x-auto">
              {report?.report_markdown ? (
                <div className="space-y-4 text-xs font-sans leading-relaxed text-foreground">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      h1: ({ children }) => (
                        <h1 className="text-lg font-bold tracking-tight text-foreground border-b border-border/80 pb-2 mb-4 flex items-center gap-2 text-cyan-400">
                          {children}
                        </h1>
                      ),
                      h2: ({ children }) => (
                        <h2 className="text-sm font-bold text-foreground mt-5 mb-2.5 flex items-center gap-1.5 text-cyan-300">
                          {children}
                        </h2>
                      ),
                      h3: ({ children }) => (
                        <h3 className="text-xs font-bold text-foreground mt-3 mb-1.5">
                          {children}
                        </h3>
                      ),
                      p: ({ children }) => (
                        <p className="text-xs text-muted-foreground my-1.5 leading-relaxed">
                          {children}
                        </p>
                      ),
                      strong: ({ children }) => (
                        <strong className="font-bold text-foreground">
                          {children}
                        </strong>
                      ),
                      ul: ({ children }) => (
                        <ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground my-2">
                          {children}
                        </ul>
                      ),
                      ol: ({ children }) => (
                        <ol className="list-decimal pl-5 space-y-1 text-xs text-muted-foreground my-2">
                          {children}
                        </ol>
                      ),
                      li: ({ children }) => (
                        <li className="text-xs text-muted-foreground">
                          {children}
                        </li>
                      ),
                      hr: () => (
                        <hr className="border-border/60 my-4" />
                      ),
                      code: ({ children }) => (
                        <code className="font-mono text-[11px] bg-surface-3 px-1.5 py-0.5 rounded border border-border text-cyan-300">
                          {children}
                        </code>
                      ),
                      table: ({ children }) => (
                        <div className="my-3 overflow-x-auto rounded-lg border border-border/80 shadow-xs">
                          <table className="w-full text-left text-xs border-collapse font-sans bg-surface-1">
                            {children}
                          </table>
                        </div>
                      ),
                      thead: ({ children }) => (
                        <thead className="border-b border-border/80 bg-surface-2/80 text-[11px] uppercase tracking-wider text-muted-foreground font-mono">
                          {children}
                        </thead>
                      ),
                      tbody: ({ children }) => (
                        <tbody className="divide-y divide-border/40 font-mono text-xs">
                          {children}
                        </tbody>
                      ),
                      tr: ({ children }) => (
                        <tr className="hover:bg-surface-2/50 transition-colors">
                          {children}
                        </tr>
                      ),
                      th: ({ children }) => (
                        <th className="py-2.5 px-3 font-semibold">
                          {children}
                        </th>
                      ),
                      td: ({ children }) => (
                        <td className="py-2.5 px-3 text-foreground">
                          {children}
                        </td>
                      ),
                    }}
                  >
                    {report.report_markdown}
                  </ReactMarkdown>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-muted-foreground font-sans">
                  <p>No evaluation report generated yet.</p>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Click &quot;Trigger Full Day Sim&quot; above to run today&apos;s simulation.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

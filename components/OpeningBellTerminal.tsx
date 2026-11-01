"use client";

import React, { useEffect, useState, useMemo, useCallback, useRef } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  FileText,
  Filter,
  Flame,
  Globe2,
  Headphones,
  Info,
  Layers,
  Newspaper,
  Pause,
  Play,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { fetchOpeningBellIntelligence } from "@/lib/api";
import { deskAudio } from "@/lib/audio-alerts";
import type {
  OpeningBellIntelligence,
  GlobalBenchmarkItem,
  SectorBarometerItem,
  MediaArticleItem,
  StockImpactItem,
  IciciOpeningBellReport,
  IciciTechnicalCall,
  IciciFundamentalPick,
  IciciKeyNewsItem,
  IciciKeyDevelopmentItem,
} from "@/lib/types";

export default function OpeningBellTerminal() {
  const [data, setData] = useState<OpeningBellIntelligence | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // View state: "summary" (Clean 60-second Executive Morning Briefing) vs "icici" (Official ICICI Direct Opening Bell) vs "analysis" (Full Deep-Dive Matrix)
  const [viewMode, setViewMode] = useState<"summary" | "icici" | "analysis">("summary");

  // ICICI Fundamental pick filter: "ALL" | "LARGE_CAP" | "MID_CAP"
  const [iciciPickFilter, setIciciPickFilter] = useState<"ALL" | "LARGE_CAP" | "MID_CAP">("ALL");

  // ICICI Key News filter
  const [keyNewsFilter, setKeyNewsFilter] = useState<"ALL" | "POSITIVE" | "NEUTRAL" | "NEGATIVE">("ALL");
  const [keyNewsSearch, setKeyNewsSearch] = useState("");
  const [showAllDevelopments, setShowAllDevelopments] = useState(false);

  // Media filter tab
  const [activeMediaTab, setActiveMediaTab] = useState<"all" | "cnbc" | "ndtv" | "brokerages">("all");

  // Stock Impact filter
  const [impactFilter, setImpactFilter] = useState<"ALL" | "POSITIVE" | "NEGATIVE">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Audio briefing synthesizer
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Live 1-sec clock
  const [currentTimeStr, setCurrentTimeStr] = useState<string>("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeStr(
        new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }).format(now)
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const loadData = useCallback(async (force = false) => {
    if (force) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const res = await fetchOpeningBellIntelligence(force);
      setData(res);
      if (force) deskAudio.playExecutionChime();
    } catch (err: any) {
      console.error("Failed to load Opening Bell intelligence:", err);
      setError(err?.message || "Failed to retrieve real-time Opening Bell intelligence.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    // Auto-poll every 60 seconds
    const pollInterval = setInterval(() => loadData(false), 60000);
    return () => clearInterval(pollInterval);
  }, [loadData]);

  // Audio Speech Synthesis Player
  const toggleAudioSpeech = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      alert("Speech synthesis is not supported on this browser.");
      return;
    }

    if (isPlayingAudio) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
      return;
    }

    if (!data?.executive_summary?.audio_script) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(data.executive_summary.audio_script);
    utterance.rate = speechRate;
    utterance.pitch = 1.0;
    utterance.lang = "en-IN";

    utterance.onend = () => {
      setIsPlayingAudio(false);
    };
    utterance.onerror = () => {
      setIsPlayingAudio(false);
    };

    speechUtteranceRef.current = utterance;
    deskAudio.playExecutionChime();
    window.speechSynthesis.speak(utterance);
    setIsPlayingAudio(true);
  }, [data, isPlayingAudio, speechRate]);

  // Filtered Stock Impacts
  const filteredImpacts = useMemo(() => {
    if (!data?.stock_impact_matrix) return [];
    return data.stock_impact_matrix.filter((item) => {
      const matchesFilter = impactFilter === "ALL" || item.impact === impactFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.symbol.toLowerCase().includes(q) ||
        item.company_name.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q) ||
        item.headline.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [data?.stock_impact_matrix, impactFilter, searchQuery]);

  // Filtered Media Articles
  const filteredMedia = useMemo(() => {
    if (!data?.media_articles) return [];
    if (activeMediaTab === "all") return data.media_articles;
    if (activeMediaTab === "cnbc") return data.media_articles.filter((a) => a.source.includes("CNBC"));
    if (activeMediaTab === "ndtv") return data.media_articles.filter((a) => a.source.includes("NDTV"));
    return data.media_articles.filter((a) => a.category.includes("Brokerage") || a.headline.toLowerCase().includes("brokerage"));
  }, [data?.media_articles, activeMediaTab]);

  // Filtered ICICI Fundamental Picks
  const filteredIciciPicks = useMemo(() => {
    const list = data?.icici_direct_report?.fundamental_picks || [];
    if (iciciPickFilter === "ALL") return list;
    if (iciciPickFilter === "LARGE_CAP") return list.filter((p) => p.cap_type.includes("Large"));
    return list.filter((p) => p.cap_type.includes("Mid") || p.cap_type.includes("Small"));
  }, [data?.icici_direct_report?.fundamental_picks, iciciPickFilter]);

  // Filtered ICICI Key News for Today (Pages 3-12)
  const filteredKeyNews = useMemo(() => {
    const list = data?.icici_direct_report?.key_news || [];
    return list.filter((item) => {
      const matchesFilter = keyNewsFilter === "ALL" || item.impact === keyNewsFilter;
      const q = keyNewsSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.symbol.toLowerCase().includes(q) ||
        item.company.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q) ||
        item.news.toLowerCase().includes(q) ||
        item.view.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [data?.icici_direct_report?.key_news, keyNewsFilter, keyNewsSearch]);

  const handlePrint = () => {
    window.print();
  };

  const iciciReport = data?.icici_direct_report;

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12 print:p-0">
      {/* ------------------------------------------------------------------ */}
      {/* 1. TOP HEADER & INTERACTIVE COMMAND BAR                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs relative overflow-hidden">
        {/* Decorative background glows */}
        <div className="absolute -top-16 -right-16 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Opening Bell Radar
              </span>
              <span className="text-xs text-muted-foreground font-mono">
                IST: <strong className="text-foreground">{currentTimeStr || "--:--:--"}</strong>
              </span>
              {data?.session_info?.label && (
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${data.session_info.badge_color}`}>
                  {data.session_info.label}
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
              <span>🌅 Opening Bell & Global Pre-Market Intelligence</span>
            </h1>
            <p className="text-xs text-muted-foreground max-w-2xl">
              Real-time synchronization across US, UK & Asian indices, institutional sector spillover, CNBC-TV18 & NDTV Profit stocks to watch, and official ICICI Direct Opening Bell research.
            </p>
          </div>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            {/* View Mode Toggle: Summary vs ICICI Opening Bell vs Full Analysis */}
            <div className="flex items-center bg-muted/60 p-1 rounded-xl border border-border">
              <button
                onClick={() => setViewMode("summary")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === "summary"
                    ? "bg-background text-foreground shadow-xs border border-border"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                <span>Summary</span>
              </button>
              <button
                onClick={() => setViewMode("icici")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === "icici"
                    ? "bg-background text-amber-300 shadow-xs border border-amber-500/40"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <FileText className="h-3.5 w-3.5 text-amber-400" />
                <span>ICICI Opening Bell</span>
              </button>
              <button
                onClick={() => setViewMode("analysis")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === "analysis"
                    ? "bg-background text-foreground shadow-xs border border-border"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Layers className="h-3.5 w-3.5 text-emerald-400" />
                <span>Global Matrix</span>
              </button>
            </div>

            {/* Audio Morning Debrief Play/Stop */}
            <button
              onClick={toggleAudioSpeech}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-xs ${
                isPlayingAudio
                  ? "bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse"
                  : "bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border-cyan-500/35"
              }`}
              title="Listen to synthesized anchor morning debrief"
            >
              {isPlayingAudio ? <Pause className="h-3.5 w-3.5" /> : <Headphones className="h-3.5 w-3.5" />}
              <span>{isPlayingAudio ? "Pause Debrief" : "🎙️ Listen Debrief"}</span>
            </button>

            {/* Print / Export */}
            <button
              onClick={handlePrint}
              className="p-2 rounded-xl bg-card hover:bg-muted text-muted-foreground hover:text-foreground border border-border transition-colors cursor-pointer"
              title="Print / Save PDF Morning Briefing"
            >
              <Printer className="h-4 w-4" />
            </button>

            {/* Refresh */}
            <button
              onClick={() => loadData(true)}
              disabled={isRefreshing || isLoading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-primary-foreground font-bold text-xs hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer shadow-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh Cues</span>
            </button>
          </div>
        </div>
      </div>

      {/* Loading state skeleton */}
      {isLoading && (
        <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-4">
          <RefreshCw className="h-8 w-8 text-cyan-400 animate-spin mx-auto" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-foreground font-mono">
              Ingesting Global Benchmarks & ICICI Direct Opening Bell Research...
            </h3>
            <p className="text-xs text-muted-foreground">
              Parsing official openingbell.pdf, Wall Street tech cues, London FTSE & commodity benchmarks
            </p>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {error && !isLoading && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-rose-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => loadData(true)}
            className="px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && data && (
        <>
          {/* ============================================================== */}
          {/* VIEW MODE 1: DEDICATED ICICI DIRECT OPENING BELL ANALYSIS       */}
          {/* ============================================================== */}
          {viewMode === "icici" && iciciReport && (
            <div className="space-y-5 animate-in fade-in duration-300">
              {/* Report Hero Banner */}
              <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-950/20 via-card to-card p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/80">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                      <FileText className="h-6 w-6 text-amber-400" />
                    </div>
                    <div>
                      <div className="text-xs font-mono uppercase tracking-wider text-amber-300 font-bold flex items-center gap-2">
                        <span>ICICI Securities · Retail Research</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-[10px] text-amber-200 border border-amber-500/30">
                          {iciciReport.report_date}
                        </span>
                      </div>
                      <h2 className="text-lg sm:text-xl font-black text-foreground">
                        {iciciReport.report_title}
                      </h2>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={iciciReport.pdf_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-mono font-bold transition-all shadow-xs"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>Open Official PDF Report</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                {/* Market Outlook & Yesterday */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-sans">
                  <div className="bg-background/60 p-4 rounded-xl border border-border/60 space-y-1.5">
                    <div className="font-mono font-bold text-amber-400 flex items-center gap-1.5">
                      <Target className="h-3.5 w-3.5" />
                      <span>Market Outlook for Today</span>
                    </div>
                    <p className="text-foreground/90 leading-relaxed">{iciciReport.market_outlook}</p>
                  </div>

                  <div className="bg-background/60 p-4 rounded-xl border border-border/60 space-y-1.5">
                    <div className="font-mono font-bold text-cyan-400 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Key Sector Developments & Yesterday</span>
                    </div>
                    <p className="text-foreground/90 leading-relaxed">{iciciReport.key_developments}</p>
                    <p className="text-[11px] text-muted-foreground pt-1 border-t border-border/40">
                      {iciciReport.market_yesterday}
                    </p>
                  </div>
                </div>
              </div>

              {/* CNX Nifty Technical Picture & Pivots */}
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-cyan-400" />
                    <span>CNX Nifty Technical Picture & Key Pivots</span>
                  </h3>
                  <span className="text-xs text-muted-foreground font-mono">ICICI Derivatives Desk</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono">
                  <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1">
                    <div className="text-[10px] text-muted-foreground font-semibold">Intraday Trend</div>
                    <div className="text-sm font-black text-amber-400">
                      {iciciReport.nifty_technical_levels.intraday_trend}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Short: {iciciReport.nifty_technical_levels.short_term_trend}</div>
                  </div>

                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3 space-y-1">
                    <div className="text-[10px] text-emerald-400 font-semibold">Intraday Support (S1–S2)</div>
                    <div className="text-sm font-black text-emerald-300">
                      {iciciReport.nifty_technical_levels.support_intraday}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Short Term: {iciciReport.nifty_technical_levels.support_short_term}</div>
                  </div>

                  <div className="rounded-xl border border-rose-500/30 bg-rose-950/15 p-3 space-y-1">
                    <div className="text-[10px] text-rose-400 font-semibold">Intraday Resistance (R1–R2)</div>
                    <div className="text-sm font-black text-rose-300">
                      {iciciReport.nifty_technical_levels.resistance_intraday}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Short Term: {iciciReport.nifty_technical_levels.resistance_short_term}</div>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1">
                    <div className="text-[10px] text-muted-foreground font-semibold">20-Day EMA (Short)</div>
                    <div className="text-sm font-black text-foreground">
                      {iciciReport.nifty_technical_levels.ema_20}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Dynamic Pullback Support</div>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1">
                    <div className="text-[10px] text-muted-foreground font-semibold">200-Day EMA (Macro)</div>
                    <div className="text-sm font-black text-foreground">
                      {iciciReport.nifty_technical_levels.ema_200}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Long-Term Secular Baseline</div>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1">
                    <div className="text-[10px] text-muted-foreground font-semibold">FII Cash Inflow</div>
                    <div className="text-sm font-black text-emerald-400">
                      +₹{iciciReport.mutual_fund_activity.fii_cash_cr.toLocaleString()} Cr
                    </div>
                    <div className="text-[10px] text-muted-foreground">DII: +₹{iciciReport.mutual_fund_activity.dii_cash_cr.toLocaleString()} Cr</div>
                  </div>
                </div>
              </div>

              {/* Daily Technical & Momentum Calls */}
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-400" />
                    <span>ICICI Daily Technical & Momentum Recommendations</span>
                  </h3>
                  <span className="text-xs text-muted-foreground font-mono">Today&apos;s Active Setups</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {iciciReport.technical_calls.map((c) => {
                    const isBuy = c.action === "BUY";
                    return (
                      <div
                        key={c.symbol}
                        className={`rounded-xl border p-4 space-y-3 ${
                          isBuy
                            ? "bg-emerald-950/20 border-emerald-500/40"
                            : "bg-rose-950/20 border-rose-500/40"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded text-xs font-mono font-black ${
                                isBuy
                                  ? "bg-emerald-500 text-black"
                                  : "bg-rose-500 text-white"
                              }`}
                            >
                              {c.action}
                            </span>
                            <span className="font-black font-mono text-sm text-foreground">{c.symbol}</span>
                            {c.name && <span className="text-xs text-muted-foreground">({c.name})</span>}
                          </div>
                          <span className="text-[10px] font-mono font-bold text-muted-foreground">{c.call_type}</span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs font-mono bg-background/50 p-2.5 rounded-lg border border-border/40">
                          <div>
                            <div className="text-[10px] text-muted-foreground">Entry Range:</div>
                            <div className="font-bold text-foreground">{c.entry_range}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-emerald-400">Target Price:</div>
                            <div className="font-black text-emerald-400">{c.target}</div>
                          </div>
                          <div>
                            <div className="text-[10px] text-rose-400">Stop Loss:</div>
                            <div className="font-bold text-rose-400">{c.stop_loss}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ICICI DIRECT KEY NEWS FOR TODAY SECTION (PAGES 3 TO 12 OF REPORT) */}
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-2">
                      <Newspaper className="h-4 w-4 text-amber-400" />
                      <span>ICICI Direct: Key News for Today (News, View &amp; Impact)</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-mono border border-amber-500/30">
                        {iciciReport.key_news?.length || 0} In-Depth Reports
                      </span>
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Structured company coverage parsed directly from Pages 3–12 of the official Opening Bell PDF
                    </p>
                  </div>

                  {/* Filter Pills & Search */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                      <input
                        type="text"
                        placeholder="Filter company or sector..."
                        value={keyNewsSearch}
                        onChange={(e) => setKeyNewsSearch(e.target.value)}
                        className="h-8 pl-8 pr-3 text-xs rounded-xl bg-background border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-amber-500 w-44 sm:w-52 font-mono"
                      />
                    </div>

                    <div className="flex items-center bg-muted/60 p-0.5 rounded-xl border border-border text-xs font-mono">
                      <button
                        onClick={() => setKeyNewsFilter("ALL")}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                          keyNewsFilter === "ALL"
                            ? "bg-card text-foreground font-bold shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        All ({iciciReport.key_news?.length || 0})
                      </button>
                      <button
                        onClick={() => setKeyNewsFilter("POSITIVE")}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                          keyNewsFilter === "POSITIVE"
                            ? "bg-emerald-500/20 text-emerald-300 font-bold shadow-xs"
                            : "text-muted-foreground hover:text-emerald-400"
                        }`}
                      >
                        🟢 Positive
                      </button>
                      <button
                        onClick={() => setKeyNewsFilter("NEUTRAL")}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                          keyNewsFilter === "NEUTRAL"
                            ? "bg-amber-500/20 text-amber-300 font-bold shadow-xs"
                            : "text-muted-foreground hover:text-amber-400"
                        }`}
                      >
                        ⚪ Neutral
                      </button>
                      <button
                        onClick={() => setKeyNewsFilter("NEGATIVE")}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                          keyNewsFilter === "NEGATIVE"
                            ? "bg-rose-500/20 text-rose-300 font-bold shadow-xs"
                            : "text-muted-foreground hover:text-rose-400"
                        }`}
                      >
                        🔴 Negative
                      </button>
                    </div>
                  </div>
                </div>

                {/* Cards Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filteredKeyNews.map((item) => {
                    const isPositive = item.impact === "POSITIVE";
                    const isNegative = item.impact === "NEGATIVE";
                    return (
                      <div
                        key={item.symbol + item.company}
                        className={`rounded-xl border transition-all p-4 space-y-3 ${
                          isPositive
                            ? "border-emerald-500/30 bg-emerald-950/10 hover:border-emerald-500/50"
                            : isNegative
                            ? "border-rose-500/30 bg-rose-950/10 hover:border-rose-500/50"
                            : "border-border/80 bg-background/50 hover:border-border"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-black text-sm text-foreground">{item.company}</span>
                              <span className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-mono font-bold text-muted-foreground">
                                {item.symbol}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5 font-sans">{item.sector}</div>
                          </div>

                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold shrink-0 border ${
                              isPositive
                                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                : isNegative
                                ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                                : "bg-amber-500/15 text-amber-400 border-amber-500/30"
                            }`}
                          >
                            {isPositive ? "▲ " : isNegative ? "▼ " : "↔ "}
                            {item.impact_label}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-border/40">
                          <div className="space-y-1">
                            <div className="font-mono font-bold text-[10px] uppercase text-muted-foreground tracking-wider flex items-center gap-1">
                              <FileText className="h-3 w-3 text-cyan-400" />
                              <span>Corporate News</span>
                            </div>
                            <p className="text-foreground/90 leading-relaxed text-[11px] font-sans">{item.news}</p>
                          </div>

                          <div className="space-y-1 bg-muted/20 p-2.5 rounded-lg border border-border/40">
                            <div className="font-mono font-bold text-[10px] uppercase text-amber-400 tracking-wider flex items-center gap-1">
                              <Sparkles className="h-3 w-3 text-amber-400" />
                              <span>ICICI Direct View</span>
                            </div>
                            <p className="text-foreground/90 leading-relaxed text-[11px] italic font-sans">{item.view}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {filteredKeyNews.length === 0 && (
                  <div className="p-8 text-center text-muted-foreground text-xs font-mono">
                    No corporate news matching filter &quot;{keyNewsFilter}&quot; or query &quot;{keyNewsSearch}&quot;.
                  </div>
                )}
              </div>

              {/* ADDITIONAL KEY DEVELOPMENTS BULLETINS (41 Bulletins from Pages 12 to 17) */}
              {iciciReport.key_developments_bullets && iciciReport.key_developments_bullets.length > 0 && (
                <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-2">
                      <Layers className="h-4 w-4 text-cyan-400" />
                      <span>Additional Corporate Developments &amp; Filings ({iciciReport.key_developments_bullets.length} Bulletins)</span>
                    </h3>
                    <button
                      onClick={() => setShowAllDevelopments(!showAllDevelopments)}
                      className="text-xs text-cyan-400 hover:text-cyan-300 font-mono flex items-center gap-1 cursor-pointer"
                    >
                      <span>{showAllDevelopments ? "Show Less" : `View All ${iciciReport.key_developments_bullets.length}`}</span>
                      {showAllDevelopments ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    {(showAllDevelopments
                      ? iciciReport.key_developments_bullets
                      : iciciReport.key_developments_bullets.slice(0, 6)
                    ).map((b, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-muted/20 border border-border/60 space-y-1.5 hover:bg-muted/30 transition-all">
                        <div className="font-mono font-bold text-foreground flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shrink-0" />
                          <span className="truncate">{b.headline}</span>
                        </div>
                        <p className="text-muted-foreground text-[11px] leading-relaxed line-clamp-3 font-sans">{b.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Top Fundamental Picks Table (Large Cap & Mid/Small Cap) */}
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      <span>ICICI Top Fundamental Picks (High Upside Conviction)</span>
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Structured research targets from ICICI Direct institutional analyst coverage
                    </p>
                  </div>

                  {/* Filter Pills */}
                  <div className="flex items-center bg-muted/60 p-0.5 rounded-xl border border-border text-xs font-mono">
                    {(["ALL", "LARGE_CAP", "MID_CAP"] as const).map((filter) => (
                      <button
                        key={filter}
                        onClick={() => setIciciPickFilter(filter)}
                        className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                          iciciPickFilter === filter
                            ? "bg-background text-foreground shadow-xs border border-border"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {filter === "ALL" ? "All Picks" : filter === "LARGE_CAP" ? "Large Cap" : "Mid & Small Cap"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-border/80">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-muted/80 text-muted-foreground border-b border-border">
                      <tr>
                        <th className="py-2.5 px-3">Company Name</th>
                        <th className="py-2.5 px-3">Stock Code</th>
                        <th className="py-2.5 px-3">Cap Profile</th>
                        <th className="py-2.5 px-3 text-right">CMP (₹)</th>
                        <th className="py-2.5 px-3 text-right">Target Price (₹)</th>
                        <th className="py-2.5 px-3 text-right">Potential Upside</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {filteredIciciPicks.map((p) => (
                        <tr key={p.stock_code} className="hover:bg-muted/40 transition-colors">
                          <td className="py-2.5 px-3 font-bold text-foreground">{p.company_name}</td>
                          <td className="py-2.5 px-3 text-cyan-300 font-bold">{p.stock_code}</td>
                          <td className="py-2.5 px-3 text-muted-foreground">{p.cap_type}</td>
                          <td className="py-2.5 px-3 text-right font-medium text-foreground">{p.cmp}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-emerald-400">{p.target_price}</td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-black">
                              <ArrowUpRight className="h-3 w-3" />
                              +{p.upside_pct}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mutual Fund: What's In... What's Out */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-xs">
                  <div className="flex items-center gap-2 text-sm font-bold font-mono text-emerald-400">
                    <Wallet className="h-4 w-4" />
                    <span>Mutual Fund: What&apos;s In (Top Institutional Buys)</span>
                  </div>
                  <div className="space-y-2">
                    {iciciReport.mutual_fund_activity.top_buys.map((stk) => (
                      <div
                        key={stk}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 text-xs font-mono"
                      >
                        <span className="font-bold text-foreground">{stk}</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/30 text-emerald-300 font-bold text-[10px]">
                          Net Inflow Accumulation
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-xs">
                  <div className="flex items-center gap-2 text-sm font-bold font-mono text-rose-400">
                    <ShieldAlert className="h-4 w-4" />
                    <span>Mutual Fund: What&apos;s Out (Top Institutional Sells)</span>
                  </div>
                  <div className="space-y-2">
                    {iciciReport.mutual_fund_activity.top_sells.map((stk) => (
                      <div
                        key={stk}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-rose-950/20 border border-rose-500/30 text-xs font-mono"
                      >
                        <span className="font-bold text-foreground">{stk}</span>
                        <span className="px-2 py-0.5 rounded bg-rose-500/30 text-rose-300 font-bold text-[10px]">
                          Profit Taking / Trimming
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Key Macro Indicators Tracked by ICICI */}
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-2">
                  <Activity className="h-4 w-4 text-cyan-400" />
                  <span>Key Macro Indicators & Economic Calendar (ICICI Tracker)</span>
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs font-mono">
                  {iciciReport.economic_indicators.map((ind) => (
                    <div key={ind.indicator} className="rounded-xl border border-border bg-muted/30 p-3 space-y-1">
                      <div className="text-[10px] text-muted-foreground font-semibold">{ind.indicator}</div>
                      <div className="text-sm font-black text-foreground">{ind.latest}</div>
                      <div className="text-[10px] text-muted-foreground">Prior: {ind.prior} ({ind.period})</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW MODE 2: EXECUTIVE SUMMARY & GLOBAL DEEP-DIVE VIEWS        */}
          {/* ============================================================== */}
          {viewMode !== "icici" && (
            <>
              {/* 2. EXECUTIVE MORNING SUMMARY CARD (TV ANCHOR / TRADER BRIEFING)   */}
              <div className="rounded-2xl border border-border bg-gradient-to-br from-card via-card to-muted/20 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-border/80">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
                      <Flame className="h-5 w-5 text-cyan-400" />
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground font-mono uppercase tracking-wider font-semibold">
                        Synthesized Opening Bias & Sentiment
                      </div>
                      <div className="text-base sm:text-lg font-black text-foreground flex items-center gap-2">
                        <span className={data.executive_summary.sentiment_color}>
                          {data.executive_summary.sentiment_label}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono font-bold">
                          Score: {data.executive_summary.bias_score > 0 ? "+" : ""}
                          {data.executive_summary.bias_score}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* FII / DII Stance Pill */}
                  <div className="flex items-center gap-2 text-xs font-mono bg-muted/60 px-3.5 py-2 rounded-xl border border-border shrink-0">
                    <span className="text-muted-foreground font-semibold">Institutional Stance:</span>
                    <span className="text-emerald-400 font-bold">FII {data.executive_summary.fii_dii_stance.fii_bias}</span>
                    <span className="text-muted-foreground">·</span>
                    <span className="text-cyan-400 font-bold">DII {data.executive_summary.fii_dii_stance.dii_bias}</span>
                  </div>
                </div>

                {/* Editorial Narrative */}
                <div className="text-sm text-foreground/90 leading-relaxed font-sans bg-background/50 p-4 rounded-xl border border-border/50">
                  {data.executive_summary.narrative}
                </div>

                {/* Key Trigger Tags */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  <span className="font-mono text-muted-foreground font-bold shrink-0">Top Pre-Market Bullish Radar:</span>
                  {data.executive_summary.top_bullish_stocks.map((sym) => (
                    <span
                      key={sym}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono font-bold flex items-center gap-1"
                    >
                      <ArrowUpRight className="h-3 w-3" />
                      {sym}
                    </span>
                  ))}
                  {data.executive_summary.top_bearish_stocks.length > 0 && (
                    <>
                      <span className="font-mono text-muted-foreground font-bold shrink-0 ml-2">Cautious Radar:</span>
                      {data.executive_summary.top_bearish_stocks.map((sym) => (
                        <span
                          key={sym}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 font-mono font-bold flex items-center gap-1"
                        >
                          <ArrowDownRight className="h-3 w-3" />
                          {sym}
                        </span>
                      ))}
                    </>
                  )}
                </div>
              </div>

              {/* ICICI Direct Quick Highlight Snapshot (Summary Widget) */}
              {iciciReport && (
                <>
                  <div className="rounded-2xl border border-amber-500/35 bg-amber-950/10 p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="h-9 w-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                        <FileText className="h-5 w-5 text-amber-400" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-xs font-mono font-bold text-amber-300 flex items-center gap-2">
                          <span>ICICI Direct Research Setup Snapshot</span>
                          <span className="text-[10px] text-muted-foreground">({iciciReport.report_date})</span>
                        </div>
                        <p className="text-xs text-foreground/90 font-mono">
                          Nifty Intraday Support: <strong className="text-emerald-400">{iciciReport.nifty_technical_levels.support_intraday}</strong> | Resistance: <strong className="text-rose-400">{iciciReport.nifty_technical_levels.resistance_intraday}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setViewMode("icici")}
                        className="px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-mono font-bold transition-all cursor-pointer"
                      >
                        View Complete ICICI Opening Bell Analysis ({iciciReport.key_news?.length || 0} Key News &amp; 17 Picks) →
                      </button>
                    </div>
                  </div>

                  {/* Top ICICI Key News Quick Snapshot in Summary View */}
                  {iciciReport.key_news && iciciReport.key_news.length > 0 && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="font-bold text-amber-400 flex items-center gap-1.5">
                          <Newspaper className="h-3.5 w-3.5" />
                          <span>ICICI Opening Bell: Key Corporate News Radar</span>
                        </span>
                        <button
                          onClick={() => setViewMode("icici")}
                          className="text-muted-foreground hover:text-amber-300 underline cursor-pointer text-[11px]"
                        >
                          Explore all {iciciReport.key_news.length} in-depth reports →
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                        {iciciReport.key_news.slice(0, 4).map((kn) => (
                          <div
                            key={kn.symbol}
                            onClick={() => setViewMode("icici")}
                            className="p-2.5 rounded-lg bg-background/70 border border-border/60 space-y-1 hover:border-amber-500/50 cursor-pointer transition-colors"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-black font-mono text-foreground text-xs">{kn.company.split("(")[0].trim()}</span>
                              <span className={`text-[10px] font-mono font-bold ${
                                kn.impact === "POSITIVE" ? "text-emerald-400" : kn.impact === "NEGATIVE" ? "text-rose-400" : "text-amber-400"
                              }`}>
                                {kn.impact === "POSITIVE" ? "▲ Positive" : kn.impact === "NEGATIVE" ? "▼ Negative" : "↔ Neutral"}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground line-clamp-2 leading-snug">{kn.news}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* 3. GLOBAL BENCHMARK RADAR (US, UK, EUROPE, COMMODITIES)           */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-2">
                    <Globe2 className="h-4 w-4 text-cyan-400" />
                    <span>Overnight Global Benchmarks (US, UK, Europe, Commodities)</span>
                  </h2>
                  <span className="text-xs text-muted-foreground font-mono">Live Quotes & 24H Delta</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {/* US Indices */}
                  {data.global_markets.us.map((item) => (
                    <div
                      key={item.symbol}
                      className="rounded-xl border border-border bg-card p-3 space-y-1.5 shadow-xs hover:border-cyan-500/40 transition-colors"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-muted-foreground truncate">{item.name}</span>
                        <span>{item.flag}</span>
                      </div>
                      <div className="text-sm font-black font-mono text-foreground">
                        {item.price > 0 ? item.price.toLocaleString() : "--"}
                      </div>
                      <div
                        className={`flex items-center gap-0.5 text-xs font-mono font-bold ${
                          item.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {item.change_pct >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        <span>
                          {item.change_pct >= 0 ? "+" : ""}
                          {item.change_pct}%
                        </span>
                      </div>
                    </div>
                  ))}

                  {/* UK & Europe */}
                  {data.global_markets.uk_europe.slice(0, 2).map((item) => (
                    <div
                      key={item.symbol}
                      className="rounded-xl border border-border bg-card p-3 space-y-1.5 shadow-xs hover:border-cyan-500/40 transition-colors"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-muted-foreground truncate">{item.name}</span>
                        <span>{item.flag}</span>
                      </div>
                      <div className="text-sm font-black font-mono text-foreground">
                        {item.price > 0 ? item.price.toLocaleString() : "--"}
                      </div>
                      <div
                        className={`flex items-center gap-0.5 text-xs font-mono font-bold ${
                          item.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {item.change_pct >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        <span>
                          {item.change_pct >= 0 ? "+" : ""}
                          {item.change_pct}%
                        </span>
                      </div>
                    </div>
                  ))}

                  {/* Macro Commodities: Brent Crude, DXY, 10Y Yield, Gold */}
                  {data.global_markets.macro.slice(0, 4).map((item) => (
                    <div
                      key={item.symbol}
                      className="rounded-xl border border-border bg-card p-3 space-y-1.5 shadow-xs hover:border-amber-500/40 transition-colors"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-muted-foreground truncate">{item.name}</span>
                        <span>{item.flag}</span>
                      </div>
                      <div className="text-sm font-black font-mono text-foreground">
                        {item.price > 0 ? `${item.price.toLocaleString()} ${item.unit || ""}` : "--"}
                      </div>
                      <div
                        className={`flex items-center gap-0.5 text-xs font-mono font-bold ${
                          item.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {item.change_pct >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        <span>
                          {item.change_pct >= 0 ? "+" : ""}
                          {item.change_pct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. SECTOR PERFORMANCE SPILLOVER BAROMETER                          */}
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-emerald-400" />
                    <span>Sector Performance Spillover — Which Sectors Performed Well</span>
                  </h2>
                  <span className="text-xs text-muted-foreground font-mono">Global Driver → Indian Counterparts</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {data.sector_barometer.map((sec) => (
                    <div
                      key={sec.sector}
                      className="rounded-xl border border-border/80 bg-muted/30 p-3.5 space-y-2.5 flex flex-col justify-between"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-xs font-mono text-foreground">{sec.sector}</h4>
                          <p className="text-[11px] text-muted-foreground">{sec.us_top_performer}</p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-black ${
                            sec.india_spillover.includes("BULLISH")
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                              : sec.india_spillover === "MARGIN_PRESSURE"
                              ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                              : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                          }`}
                        >
                          {sec.india_spillover}
                        </span>
                      </div>

                      <p className="text-xs text-foreground/80 leading-relaxed font-sans">{sec.impact_summary}</p>

                      <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-border/50 text-[10px] font-mono">
                        <span className="text-muted-foreground font-semibold">Traction on:</span>
                        {sec.affected_stocks.map((stk) => (
                          <span key={stk} className="px-1.5 py-0.5 rounded bg-card border border-border text-foreground font-bold">
                            {stk}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 5. NEWS-TO-STOCK POSITIVE 🟢 VS NEGATIVE 🔴 IMPACT MATRIX         */}
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-2">
                      <Zap className="h-4 w-4 text-amber-400" />
                      <span>News-to-Stock Impact Matrix (Positive 🟢 vs Negative 🔴)</span>
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Exact stock reactions, expected opening gap percentage, and institutional analyst rationale
                    </p>
                  </div>

                  {/* Filters & Search */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Search Bar */}
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search stock or catalyst..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-8 pr-3 py-1.5 rounded-xl bg-muted/60 border border-border text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-cyan-500 w-48 sm:w-56"
                      />
                      {searchQuery && (
                        <button
                          onClick={() => setSearchQuery("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {/* Filter Pills */}
                    <div className="flex items-center bg-muted/60 p-0.5 rounded-xl border border-border text-xs font-mono">
                      {(["ALL", "POSITIVE", "NEGATIVE"] as const).map((mode) => (
                        <button
                          key={mode}
                          onClick={() => setImpactFilter(mode)}
                          className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                            impactFilter === mode
                              ? mode === "POSITIVE"
                                ? "bg-emerald-500/25 text-emerald-300 border border-emerald-500/40"
                                : mode === "NEGATIVE"
                                ? "bg-rose-500/25 text-rose-300 border border-rose-500/40"
                                : "bg-background text-foreground shadow-xs border border-border"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {mode === "POSITIVE" ? "🟢 Positive" : mode === "NEGATIVE" ? "🔴 Negative" : "All Cues"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Matrix Cards / Table */}
                {filteredImpacts.length === 0 ? (
                  <div className="py-12 text-center text-muted-foreground text-xs font-mono space-y-2">
                    <Info className="h-6 w-6 mx-auto text-muted-foreground" />
                    <p>No stock catalysts matched your current search / filter.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredImpacts.map((item) => {
                      const isPositive = item.impact === "POSITIVE";
                      const isNegative = item.impact === "NEGATIVE";

                      return (
                        <div
                          key={item.symbol}
                          className={`rounded-xl border p-4 space-y-3 transition-all hover:shadow-md ${
                            isPositive
                              ? "bg-emerald-950/20 border-emerald-500/35 hover:border-emerald-500/60"
                              : isNegative
                              ? "bg-rose-950/20 border-rose-500/35 hover:border-rose-500/60"
                              : "bg-muted/30 border-border hover:border-border/80"
                          }`}
                        >
                          {/* Header Row */}
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-black text-sm text-foreground">{item.symbol}</span>
                                <span className="text-[10px] text-muted-foreground font-mono font-medium">({item.sector})</span>
                              </div>
                              <div className="text-xs text-foreground/80 font-semibold">{item.company_name}</div>
                            </div>

                            {/* Direction Badge */}
                            <div
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase tracking-wide flex items-center gap-1 shrink-0 ${
                                isPositive
                                  ? "bg-emerald-500/25 text-emerald-300 border border-emerald-500/40"
                                  : isNegative
                                  ? "bg-rose-500/25 text-rose-300 border border-rose-500/40"
                                  : "bg-amber-500/25 text-amber-300 border border-amber-500/40"
                              }`}
                            >
                              {isPositive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                              <span>{item.impact}</span>
                            </div>
                          </div>

                          {/* Headline & Source */}
                          <div className="space-y-1">
                            <div className="text-[10px] font-mono text-cyan-300 flex items-center gap-1">
                              <span>Source:</span>
                              <strong>{item.news_source}</strong>
                            </div>
                            <p className="text-xs text-foreground font-medium leading-snug line-clamp-2">{item.headline}</p>
                          </div>

                          {/* Stats & Call */}
                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/50 text-xs font-mono">
                            <div className="bg-background/40 p-2 rounded-lg border border-border/40">
                              <div className="text-[10px] text-muted-foreground">Expected Move:</div>
                              <div className={`font-black ${isPositive ? "text-emerald-400" : isNegative ? "text-rose-400" : "text-amber-400"}`}>
                                {item.expected_move}
                              </div>
                            </div>
                            <div className="bg-background/40 p-2 rounded-lg border border-border/40">
                              <div className="text-[10px] text-muted-foreground">Action Call:</div>
                              <div className="font-bold text-foreground truncate">{item.action_call}</div>
                            </div>
                          </div>

                          {/* Rationale & Read Link */}
                          <div className="space-y-2 pt-1 text-xs">
                            <p className="text-[11px] text-muted-foreground leading-relaxed font-sans">{item.rationale}</p>
                            {item.url && (
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-400 hover:text-cyan-300 transition-colors"
                              >
                                <span>Read Verified Media Coverage</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 6. MEDIA OPENING BELL RADAR (CNBC-TV18, NDTV PROFIT, ICICI DIRECT) */}
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-foreground font-mono uppercase tracking-wider flex items-center gap-2">
                      <BellRing className="h-4 w-4 text-cyan-400" />
                      <span>Media Watchlists: CNBC-TV18 & NDTV Profit Morning Buzz</span>
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Direct RSS feed integration of pre-market & opening bell watchlists
                    </p>
                  </div>

                  {/* Media Channel Tabs */}
                  <div className="flex items-center bg-muted/60 p-0.5 rounded-xl border border-border text-xs font-mono">
                    <button
                      onClick={() => setActiveMediaTab("all")}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                        activeMediaTab === "all" ? "bg-background text-foreground shadow-xs border border-border" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      All Feeds
                    </button>
                    <button
                      onClick={() => setActiveMediaTab("cnbc")}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                        activeMediaTab === "cnbc" ? "bg-background text-foreground shadow-xs border border-border" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      📺 CNBC-TV18
                    </button>
                    <button
                      onClick={() => setActiveMediaTab("ndtv")}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                        activeMediaTab === "ndtv" ? "bg-background text-foreground shadow-xs border border-border" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      📰 NDTV Profit
                    </button>
                    <button
                      onClick={() => setActiveMediaTab("brokerages")}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                        activeMediaTab === "brokerages" ? "bg-background text-foreground shadow-xs border border-border" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      📊 Brokerage Calls
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredMedia.map((article) => (
                    <div
                      key={article.id}
                      className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2 flex flex-col justify-between hover:border-cyan-500/40 transition-colors"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="flex items-center gap-1 font-bold text-cyan-300">
                            <span>{article.source_icon}</span>
                            <span>{article.source}</span>
                          </span>
                          <span className="text-muted-foreground text-[10px]">{article.published_at}</span>
                        </div>

                        <h4 className="text-xs font-bold text-foreground leading-snug line-clamp-2">
                          {article.headline}
                        </h4>

                        {article.summary && (
                          <p className="text-[11px] text-muted-foreground leading-relaxed font-sans line-clamp-3">
                            {article.summary.replace(/<[^>]*>?/gm, "")}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[10px] font-mono">
                        {article.matched_symbol ? (
                          <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-bold border border-cyan-500/30">
                            Ticker: {article.matched_symbol}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">General Macro Market</span>
                        )}

                        <a
                          href={article.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-bold"
                        >
                          <span>Read Story</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}


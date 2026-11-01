"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Play,
  Pause,
  Square,
  Volume2,
  VolumeX,
  Sparkles,
  Radio,
  Tag,
  Sliders,
  Copy,
  Check,
  Download,
  FileText,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Clock,
  Mic,
  Headphones,
  Newspaper,
  AlertCircle,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { NewsArticle, EarningsRow, Quarter } from "@/lib/types";

interface NewsAudioDebriefProps {
  symbol: string;
  companyName?: string;
  stats?: {
    lastPrice?: number | null;
    changePercent?: number | null;
    currency?: string | null;
    peRatio?: number | null;
    sector?: string | null;
    industry?: string | null;
    marketCap?: number | null;
    shortName?: string | null;
    beta?: number | null;
    rsi14?: number | null;
    trendSignal?: string | null;
  } | null;
  regimesData?: any;
  sentimentSummary?: string;
  newsArticles?: NewsArticle[];
  earningsHistory?: EarningsRow[];
  quarters?: Quarter[];
  postMarketDebriefs?: any[];
  isLoadingNews?: boolean;
}

type DebriefTopic = "catalyst" | "earnings" | "regime" | "playbook";

interface TopicOption {
  id: DebriefTopic;
  label: string;
  icon: string;
  badge: string;
}

const DEBRIEF_TOPICS: TopicOption[] = [
  { id: "catalyst", label: "Morning Catalyst & News", icon: "⚡", badge: "Live News Feed" },
  { id: "earnings", label: "Fundamental & Concall", icon: "📊", badge: "Earnings & Margins" },
  { id: "regime", label: "Macro & Volatility Regime", icon: "🛡️", badge: "Systemic Risk" },
  { id: "playbook", label: "Desk Action Playbook", icon: "🎯", badge: "Execution Bias" },
];

const TRENDING_BUZZWORDS = [
  { tag: "#CapexSupercycle", sentiment: "positive" },
  { tag: "#CustomsDutyImpact", sentiment: "negative" },
  { tag: "#MarginCompression", sentiment: "negative" },
  { tag: "#Q2EarningsBeat", sentiment: "positive" },
  { tag: "#GoldPriceSpike", sentiment: "neutral" },
  { tag: "#BrentCrudeDip", sentiment: "positive" },
  { tag: "#RateCutHopes", sentiment: "neutral" },
  { tag: "#TariffUncertainty", sentiment: "negative" },
];

export function NewsAudioDebrief({
  symbol,
  companyName,
  stats,
  regimesData,
  sentimentSummary,
  newsArticles = [],
  earningsHistory = [],
  quarters = [],
  postMarketDebriefs = [],
  isLoadingNews = false,
}: NewsAudioDebriefProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>("");
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [volume, setVolume] = useState<number>(1.0);
  const [isMuted, setIsMuted] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<DebriefTopic>("catalyst");
  const [showTranscript, setShowTranscript] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [copied, setCopied] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const cleanSymbol = symbol.replace(".NS", "").replace(".BO", "");
  const name = companyName || cleanSymbol;
  const currency = stats?.currency || (symbol.includes(".NS") || symbol.includes(".BO") ? "INR" : "USD");
  const price = stats?.lastPrice != null ? `${currency === "INR" ? "₹" : "$"}${stats.lastPrice.toLocaleString()}` : "market price";
  const changePct = stats?.changePercent != null ? `${stats.changePercent >= 0 ? "+" : ""}${stats.changePercent.toFixed(2)}%` : "0.0%";
  const peStr = stats?.peRatio ? `${stats.peRatio.toFixed(1)} times price to earnings` : "industry average valuation";
  const sector = stats?.sector || "Equities";

  // Identify symbol-specific post-market causal debriefs
  const matchedDebrief = useMemo(() => {
    if (!postMarketDebriefs || postMarketDebriefs.length === 0) return null;
    return (
      postMarketDebriefs.find(
        (d: any) =>
          d.symbol === symbol ||
          d.symbol?.replace(".NS", "") === cleanSymbol ||
          d.company_name?.toLowerCase().includes(cleanSymbol.toLowerCase())
      ) || null
    );
  }, [postMarketDebriefs, symbol, cleanSymbol]);

  // Count positive vs negative articles from live news feed
  const newsSentimentStats = useMemo(() => {
    if (!newsArticles || newsArticles.length === 0) {
      return { pos: 0, neg: 0, neu: 0, total: 0 };
    }
    let pos = 0;
    let neg = 0;
    let neu = 0;
    newsArticles.forEach((a) => {
      const score = a.sentiment?.score ?? 0;
      if (score > 0.1) pos++;
      else if (score < -0.1) neg++;
      else neu++;
    });
    return { pos, neg, neu, total: newsArticles.length };
  }, [newsArticles]);

  // Initialize SpeechSynthesis and available voices
  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      setSpeechSupported(true);

      const updateVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          setAvailableVoices(voices);
          // Prefer Indian English or high quality Natural English voices
          const preferred =
            voices.find((v) => v.lang === "en-IN") ||
            voices.find((v) => v.lang.startsWith("en") && v.name.includes("Natural")) ||
            voices.find((v) => v.lang.startsWith("en") && (v.name.includes("Google") || v.name.includes("Microsoft"))) ||
            voices.find((v) => v.lang.startsWith("en")) ||
            voices[0];
          if (preferred) setSelectedVoiceURI(preferred.voiceURI);
        }
      };

      updateVoices();
      window.speechSynthesis.onvoiceschanged = updateVoices;
    }
  }, []);

  // Timer handling during playback
  useEffect(() => {
    if (isPlaying) {
      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying]);

  // Filter out any generic exchange spam or aggregator placeholders
  const filteredArticles = useMemo(() => {
    if (!newsArticles || newsArticles.length === 0) return [];
    return newsArticles.filter((art) => {
      const lower = (art.title || "").toLowerCase();
      return (
        !lower.includes("national stock exchange of india limited (nse) share price") &&
        !lower.includes("bombay stock exchange (bse) share price") &&
        !lower.includes("share price bse - techgraph") &&
        !lower.includes("share price nse - techgraph")
      );
    });
  }, [newsArticles]);

  // Generate dynamic debrief scripts based on live news, real earnings, causal debriefs, and macro regimes
  const generatedScript = useMemo(() => {
    if (sentimentSummary && selectedTopic === "catalyst") {
      return sentimentSummary;
    }

    const hasLiveNews = filteredArticles && filteredArticles.length > 0;
    const topArticles = hasLiveNews ? filteredArticles.slice(0, 3) : [];

    switch (selectedTopic) {
      case "catalyst": {
        let script = `Live intelligence debrief for ${name}, trading on the exchange under ticker ${cleanSymbol}. The stock is currently quoted at ${price}, displaying a session move of ${changePct}. `;

        if (hasLiveNews) {
          script += `Our live news scraping engine has ingested ${newsSentimentStats.total} recent media catalysts, registering ${newsSentimentStats.pos} positive catalysts and ${newsSentimentStats.neg} cautious headlines. `;

          if (topArticles.length > 0) {
            const cleanTitle1 = topArticles[0].title.replace(/[-|].*$/, "").trim();
            script += `Primary market headline reports: "${cleanTitle1}" via ${topArticles[0].source || "financial media"}. `;
            if (topArticles[1]) {
              const cleanTitle2 = topArticles[1].title.replace(/[-|].*$/, "").trim();
              script += `Secondary catalyst notes: "${cleanTitle2}". `;
            }
          }
        } else {
          script += `Market news sentiment indicates ongoing institutional evaluation with order book monitoring and domestic liquidity tracking. `;
        }

        if (matchedDebrief) {
          script += `Post-market root-cause forensics highlight causal driver: ${matchedDebrief.root_cause_summary}. Expectation gap noted: ${matchedDebrief.expectation_gap}. `;
        }

        script += `Traders are advised to watch intraday volume confirmation and sector rotation triggers.`;
        return script;
      }

      case "earnings": {
        let script = `Fundamental, earnings, and concall debrief for ${name}. ${cleanSymbol} is currently valued at approximately ${peStr} in the ${sector} sector. `;

        // Analyze real earnings history
        if (earningsHistory && earningsHistory.length > 0) {
          const latest = earningsHistory[earningsHistory.length - 1];
          const surprise = latest.surprisePercent;
          const epsRep = latest.epsReported != null ? latest.epsReported.toFixed(2) : "reported level";
          const epsEst = latest.epsEstimate != null ? latest.epsEstimate.toFixed(2) : "consensus";

          script += `In the latest quarterly reporting cycle, reported earnings per share came in at ${epsRep} versus consensus estimate of ${epsEst}, `;
          if (surprise != null) {
            if (surprise >= 0) {
              script += `delivering a positive earnings surprise beat of ${surprise.toFixed(1)} percent. `;
            } else {
              script += `registering an earnings surprise miss of ${Math.abs(surprise).toFixed(1)} percent. `;
            }
          }
        }

        // Analyze quarterly revenue / net income if available
        if (quarters && quarters.length > 0) {
          const latestQ = quarters[quarters.length - 1];
          if (latestQ.revenue != null && latestQ.netIncome != null) {
            const revCr = (latestQ.revenue / 1e7).toFixed(0);
            const patCr = (latestQ.netIncome / 1e7).toFixed(0);
            script += `Latest quarterly revenue stood at ₹${Number(revCr).toLocaleString()} Crore with net profit of ₹${Number(patCr).toLocaleString()} Crore. `;
          }
        }

        if (matchedDebrief) {
          script += `Crucially, management concall and balance sheet analysis reveals: ${matchedDebrief.root_cause_summary}, with key operational drag: ${matchedDebrief.expectation_gap}. `;
        } else {
          script += `Operating margins remain closely tracked against raw material costs, inventory adjustments, and pricing discipline. `;
        }

        script += `From an intrinsic compounding perspective, analysts emphasize operating leverage, cash conversion cycles, and return on capital.`;
        return script;
      }

      case "regime": {
        const activeRegime = regimesData?.activeRegime || regimesData?.regime_summary || "Risk-On / Mixed";
        const betaVal = stats?.beta != null ? stats.beta.toFixed(2) : "1.0";

        let script = `Macro and Volatility Regime Analysis for ${name}. Cross-asset quantitative models classify current market conditions under a ${activeRegime} environment. `;
        script += `${cleanSymbol} displays a systemic beta of ${betaVal} relative to the benchmark index. `;

        if (matchedDebrief && matchedDebrief.macro_regime_during_event) {
          script += `During recent structural market events, macro conditions were tagged as ${matchedDebrief.macro_regime_during_event}. `;
        }

        script += `External macro variables including Brent crude oil fluctuations, domestic institutional SIP liquidity, and global interest rate cues remain the dominant market drivers. During risk-off trading sessions, high-beta assets experience amplified volatility, while resilient compounders provide structural downside absorption.`;
        return script;
      }

      case "playbook": {
        const hasNegativeMiss =
          (earningsHistory.length > 0 && (earningsHistory[earningsHistory.length - 1].surprisePercent ?? 0) < 0) ||
          newsSentimentStats.neg > newsSentimentStats.pos ||
          (matchedDebrief && (matchedDebrief.causal_tag?.includes("MISS") || matchedDebrief.causal_tag?.includes("TRAP") || matchedDebrief.causal_tag?.includes("MARGIN") || matchedDebrief.causal_tag?.includes("CUSTOMS")));

        let script = `Trading Desk Action Playbook for ${name}. At current price of ${price} with session change of ${changePct}, `;

        if (hasNegativeMiss) {
          script += `institutional desks emphasize capital protection and caution. Given recent earnings margin contraction, expectation gap, or negative news skew, avoid aggressive dip buying until price structure establishes clear basing support. For swing traders, keep tight trailing stop losses and monitor resistance near prior swing highs. `;
        } else {
          script += `institutional desks maintain a constructive posture. For long-term compounding portfolios, continue phased accumulation on technical pullbacks. For tactical momentum desks, look for breakout confirmation above short-term moving averages with risk-to-reward ratio targeting three to one. `;
        }

        script += `Always maintain disciplined risk sizing and capital allocation rules.`;
        return script;
      }
    }
  }, [
    selectedTopic,
    name,
    cleanSymbol,
    price,
    changePct,
    peStr,
    sector,
    stats,
    sentimentSummary,
    newsArticles,
    earningsHistory,
    quarters,
    matchedDebrief,
    newsSentimentStats,
    regimesData,
  ]);

  const estimatedDuration = useMemo(() => {
    const wordCount = generatedScript.split(/\s+/).length;
    return Math.round((wordCount / (130 * speechRate)) * 60);
  }, [generatedScript, speechRate]);

  const handlePlay = () => {
    if (!speechSupported) return;

    if (isPlaying) {
      window.speechSynthesis.pause();
      setIsPlaying(false);
    } else {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(generatedScript);
      utterance.rate = speechRate;
      utterance.pitch = 1.0;
      utterance.volume = isMuted ? 0 : volume;

      if (selectedVoiceURI) {
        const voiceObj = availableVoices.find((v) => v.voiceURI === selectedVoiceURI);
        if (voiceObj) utterance.voice = voiceObj;
      }

      utterance.onend = () => {
        setIsPlaying(false);
        setElapsedSeconds(0);
      };
      utterance.onerror = () => {
        setIsPlaying(false);
        setElapsedSeconds(0);
      };

      window.speechSynthesis.speak(utterance);
      setIsPlaying(true);
    }
  };

  const handleStop = () => {
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setElapsedSeconds(0);
  };

  const handleCopyTranscript = () => {
    navigator.clipboard.writeText(generatedScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadTranscript = () => {
    const blob = new Blob(
      [
        `=======================================================\n`,
        `AI AUDIO DEBRIEF INTEL REPORT\n`,
        `Ticker: ${symbol} (${name}) | Date: ${new Date().toLocaleDateString()}\n`,
        `Topic: ${DEBRIEF_TOPICS.find((t) => t.id === selectedTopic)?.label}\n`,
        `Live News Articles Synced: ${newsArticles.length}\n`,
        `=======================================================\n\n`,
        `TRANSCRIPT:\n`,
        generatedScript,
        `\n\nGenerated by Antigravity Quantitative Intelligence Engine.`,
      ],
      { type: "text/plain;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${cleanSymbol}_debrief_${selectedTopic}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="rounded-2xl border border-border bg-gradient-to-r from-card via-card/90 to-surface-1 p-5 shadow-lg relative overflow-hidden space-y-4">
      {/* Top Bar: Title, Topic Selector, Player Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left Info & Waveform */}
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400">
              <Radio className="h-4 w-4 animate-pulse" />
            </span>
            <h3 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
              <span>AI Audio Morning Debrief & Voice Brief</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                VOICE SYNTHESIS
              </span>
            </h3>

            {newsArticles.length > 0 && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex items-center gap-1">
                <Newspaper className="h-3 w-3" />
                {newsArticles.length} Live News Synced
              </span>
            )}

            {matchedDebrief && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-400 border border-purple-500/30 flex items-center gap-1">
                <Sparkles className="h-3 w-3" />
                Causal Forensic Linked
              </span>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            Synthesized institutional intelligence audio digest for <strong>{name} ({cleanSymbol})</strong> with real-time news headlines, earnings margins, and macro catalysts.
          </p>

          {/* Animated Waveform Visualizer & Elapsed Counter */}
          <div className="pt-2 flex items-center gap-1.5 h-6">
            {[40, 75, 55, 90, 60, 30, 85, 45, 95, 65, 50, 70, 35, 80, 50, 65, 85, 40].map((h, i) => (
              <div
                key={i}
                className={`w-1 rounded-full transition-all duration-300 ${
                  isPlaying ? "bg-emerald-400 animate-pulse" : "bg-muted-foreground/30"
                }`}
                style={{
                  height: isPlaying ? `${Math.max(6, Math.min(24, h * (0.4 + Math.random() * 0.6)))}px` : "6px",
                }}
              />
            ))}
            <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground ml-2">
              <span className={isPlaying ? "text-emerald-400 font-bold" : ""}>
                {formatTimer(elapsedSeconds)}
              </span>
              <span>/</span>
              <span>{formatTimer(estimatedDuration)}</span>
            </div>
          </div>
        </div>

        {/* Right Player Buttons & Settings */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePlay}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all shadow-md shadow-emerald-500/20 cursor-pointer"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" />
                <span>Pause Audio</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Play Briefing ({formatTimer(estimatedDuration)})</span>
              </>
            )}
          </button>

          {isPlaying && (
            <button
              type="button"
              onClick={handleStop}
              className="p-2 rounded-xl text-xs font-medium bg-muted hover:bg-muted/80 text-foreground border border-border transition-all cursor-pointer"
              title="Stop Audio"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSettings(!showSettings)}
            className={`p-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
              showSettings
                ? "bg-accent/20 border-accent/40 text-accent"
                : "bg-surface-2 border-border text-muted-foreground hover:text-foreground"
            }`}
            title="Audio & Voice Settings"
          >
            <Sliders className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowTranscript(!showTranscript)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
              showTranscript
                ? "bg-purple-500/15 border-purple-500/30 text-purple-300"
                : "bg-surface-2 border-border text-muted-foreground hover:text-foreground"
            }`}
            title="Read Transcript"
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Transcript</span>
            {showTranscript ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {/* Topic Switcher Strip */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/50">
        <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1 mr-1">
          <Headphones className="h-3 w-3 text-cyan-400" />
          Briefing Angle:
        </span>
        {DEBRIEF_TOPICS.map((topic) => {
          const isActive = selectedTopic === topic.id;
          return (
            <button
              key={topic.id}
              type="button"
              onClick={() => {
                if (isPlaying) handleStop();
                setSelectedTopic(topic.id);
              }}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                isActive
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-xs"
                  : "bg-surface-2/60 text-muted-foreground hover:text-foreground border border-border"
              }`}
            >
              <span>{topic.icon}</span>
              <span>{topic.label}</span>
              <span
                className={`text-[9px] font-mono px-1.5 py-0.2 rounded ${
                  isActive ? "bg-emerald-500/30 text-emerald-200" : "bg-muted text-muted-foreground"
                }`}
              >
                {topic.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live Synced News Headlines Strip (When Available) */}
      {filteredArticles.length > 0 && (
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-950/10 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-bold text-cyan-300 flex items-center gap-1.5">
              <Newspaper className="h-3.5 w-3.5 text-cyan-400" />
              Latest Ingested News Catalysts ({filteredArticles.length})
            </span>
            <span className="text-[10px] font-mono text-muted-foreground">
              {newsSentimentStats.pos} Positive · {newsSentimentStats.neg} Cautious
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {filteredArticles.slice(0, 2).map((art, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 bg-surface-1/80 border border-border/80 p-2 rounded-lg"
              >
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold shrink-0 mt-0.5 ${
                    (art.sentiment?.score ?? 0) > 0.1
                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                      : (art.sentiment?.score ?? 0) < -0.1
                      ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                      : "bg-muted text-muted-foreground border border-border"
                  }`}
                >
                  {(art.sentiment?.score ?? 0) > 0.1 ? "BULLISH" : (art.sentiment?.score ?? 0) < -0.1 ? "BEARISH" : "NEUTRAL"}
                </span>
                <div className="space-y-0.5 min-w-0">
                  <p className="text-foreground font-medium truncate text-[11px]" title={art.title}>
                    {art.title}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Source: <span className="font-semibold text-secondary">{art.source || "Feed"}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Voice & Speed Settings Tray (Expandable) */}
      {showSettings && (
        <div className="p-3.5 rounded-xl border border-border bg-surface-2/80 space-y-3 text-xs animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Voice Dropdown */}
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <span className="text-muted-foreground font-mono text-[11px] shrink-0">Voice Profile:</span>
              <select
                value={selectedVoiceURI}
                onChange={(e) => setSelectedVoiceURI(e.target.value)}
                className="w-full bg-surface-1 border border-border rounded-lg px-2.5 py-1 text-xs text-foreground focus:outline-none focus:border-accent"
              >
                {availableVoices.length === 0 ? (
                  <option value="">Default System Voice</option>
                ) : (
                  availableVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Speed Multiplier */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-muted-foreground font-mono text-[11px]">Speed:</span>
              {[0.8, 1.0, 1.2, 1.5].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setSpeechRate(rate)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all cursor-pointer ${
                    speechRate === rate
                      ? "bg-emerald-500 text-slate-950 font-bold"
                      : "bg-surface-1 text-muted-foreground hover:text-foreground border border-border"
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>

            {/* Volume Toggle */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsMuted(!isMuted)}
                className="p-1 rounded bg-surface-1 border border-border text-muted-foreground hover:text-foreground cursor-pointer"
                title={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transcript Drawer (Expandable) */}
      {showTranscript && (
        <div className="p-4 rounded-xl border border-purple-500/20 bg-purple-950/10 space-y-3 animate-in fade-in duration-200">
          <div className="flex items-center justify-between border-b border-purple-500/20 pb-2">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-purple-400" />
              <span className="text-xs font-bold text-foreground font-mono uppercase tracking-wider">
                Full Audio Brief Transcript
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyTranscript}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-surface-2 border border-border text-[11px] text-muted-foreground hover:text-foreground transition-all cursor-pointer"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadTranscript}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-surface-2 border border-border text-[11px] text-muted-foreground hover:text-foreground transition-all cursor-pointer"
              >
                <Download className="h-3 w-3" />
                <span>Save Intel Brief</span>
              </button>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-foreground/90 font-sans whitespace-pre-line bg-surface-1/60 p-3 rounded-lg border border-border/60">
            {generatedScript}
          </p>
        </div>
      )}

      {/* Trending Buzzword Pills */}
      <div className="pt-2 border-t border-border/60 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1 mr-1">
          <Tag className="h-3 w-3 text-purple-400" />
          Active Market Themes:
        </span>
        {TRENDING_BUZZWORDS.map((b) => (
          <span
            key={b.tag}
            className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border ${
              b.sentiment === "positive"
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                : b.sentiment === "negative"
                ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                : "bg-muted text-muted-foreground border-border"
            }`}
          >
            {b.tag}
          </span>
        ))}
      </div>
    </div>
  );
}

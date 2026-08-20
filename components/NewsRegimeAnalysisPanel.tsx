"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Compass,
  ExternalLink,
  FileText,
  Filter,
  Globe2,
  Info,
  Layers,
  Newspaper,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Volume2,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatNumber, formatPercent } from "@/lib/format";
import type { NewsRegimeAnalysisResponse, RecentEventItem, RegimeStats } from "@/lib/types";

interface NewsRegimeAnalysisPanelProps {
  data: NewsRegimeAnalysisResponse | null;
  loading?: boolean;
}

const REGIME_CONFIG = {
  newsDay: {
    label: "Company News Day",
    sub: "Earnings & Corporate Shocks",
    color: "#f59e0b", // Amber
    badgeClass: "bg-amber-500/10 text-amber-400 border-amber-500/30",
    icon: Zap,
    desc: "Quarterly results, corporate filings, block deals, and heavy idiosyncratic volume.",
  },
  nonNewsDay: {
    label: "Non-News Day",
    sub: "Noise & Mean Reversion",
    color: "#06b6d4", // Cyan
    badgeClass: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30",
    icon: Compass,
    desc: "Routine sessions without corporate filings or major global market disruption.",
  },
  positiveGlobal: {
    label: "Positive Global Day",
    sub: "Global Risk-On / FII Inflows",
    color: "#10b981", // Emerald
    badgeClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
    icon: TrendingUp,
    desc: "Overnight Wall Street / Asian market rallies and strong global risk appetite.",
  },
  negativeGlobal: {
    label: "Negative Global Day",
    sub: "Global Risk-Off / Headwinds",
    color: "#f43f5e", // Rose
    badgeClass: "bg-rose-500/10 text-rose-400 border-rose-500/30",
    icon: TrendingDown,
    desc: "Global equity sell-offs, crude oil spikes, geopolitical stress, and FII outflows.",
  },
};

export default function NewsRegimeAnalysisPanel({ data, loading }: NewsRegimeAnalysisPanelProps) {
  const [activeChartTab, setActiveChartTab] = useState<"metrics" | "trajectory">("metrics");
  const [tableFilter, setTableFilter] = useState<string>("all");

  const regimes = data?.regimes;
  const context = data?.marketContext;

  // Comparison Bar Chart Data
  const barChartData = useMemo(() => {
    if (!regimes) return [];
    return [
      {
        regime: "Company News",
        avgReturn: regimes.newsDay.avgReturn,
        intradayVol: regimes.newsDay.avgIntradayVol,
        volMultiplier: regimes.newsDay.volumeMultiplier,
        winRate: regimes.newsDay.winRate,
        fill: "#f59e0b",
      },
      {
        regime: "Non-News (Quiet)",
        avgReturn: regimes.nonNewsDay.avgReturn,
        intradayVol: regimes.nonNewsDay.avgIntradayVol,
        volMultiplier: regimes.nonNewsDay.volumeMultiplier,
        winRate: regimes.nonNewsDay.winRate,
        fill: "#06b6d4",
      },
      {
        regime: "Positive Global",
        avgReturn: regimes.positiveGlobal.avgReturn,
        intradayVol: regimes.positiveGlobal.avgIntradayVol,
        volMultiplier: regimes.positiveGlobal.volumeMultiplier,
        winRate: regimes.positiveGlobal.winRate,
        fill: "#10b981",
      },
      {
        regime: "Negative Global",
        avgReturn: regimes.negativeGlobal.avgReturn,
        intradayVol: regimes.negativeGlobal.avgIntradayVol,
        volMultiplier: regimes.negativeGlobal.volumeMultiplier,
        winRate: regimes.negativeGlobal.winRate,
        fill: "#f43f5e",
      },
    ];
  }, [regimes]);

  // Filtered Events Table
  const filteredEvents = useMemo(() => {
    if (!data?.recentEvents) return [];
    if (tableFilter === "all") return data.recentEvents;
    return data.recentEvents.filter((ev) => ev.regime === tableFilter);
  }, [data?.recentEvents, tableFilter]);

  if (loading) {
    return (
      <section className="rounded-lg border border-line bg-surface-1 p-5 space-y-4 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-6 w-72 bg-surface-2 rounded" />
          <div className="h-6 w-28 bg-surface-2 rounded" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-32 bg-surface-2/60 rounded-md" />
          <div className="h-32 bg-surface-2/60 rounded-md" />
          <div className="h-32 bg-surface-2/60 rounded-md" />
          <div className="h-32 bg-surface-2/60 rounded-md" />
        </div>
        <div className="h-64 bg-surface-2/40 rounded-md" />
      </section>
    );
  }

  if (!data || !regimes) {
    return null;
  }

  return (
    <section
      aria-label="Stock Movement & News Regime Analysis"
      className="rounded-lg border border-line bg-surface-1 p-4 md:p-5 space-y-5"
    >
      {/* Header Strip */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Globe2 className="h-5 w-5 text-accent" aria-hidden />
            <h2 className="text-base font-bold text-foreground tracking-tight">
              Stock Movement Across News & Global Macro Regimes
            </h2>
            {context?.isIndianEquities && (
              <span className="rounded bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent border border-accent/30 uppercase tracking-wide">
                NSE / BSE Priority
              </span>
            )}
          </div>
          <p className="text-xs text-muted mt-1">
            Empirical price action breakdown across {context?.sampleDays || 380}+ trading days vs{" "}
            <span className="text-secondary font-medium font-mono">{context?.primaryBenchmark}</span> &{" "}
            <span className="text-secondary font-medium font-mono">{context?.globalBenchmark}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-line bg-surface-2/60 p-0.5 text-xs">
            <button
              onClick={() => setActiveChartTab("metrics")}
              className={`flex items-center gap-1.5 px-3 py-1 rounded font-medium transition-all ${
                activeChartTab === "metrics"
                  ? "bg-accent text-surface-0 shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Regime Comparison
            </button>
            <button
              onClick={() => setActiveChartTab("trajectory")}
              className={`flex items-center gap-1.5 px-3 py-1 rounded font-medium transition-all ${
                activeChartTab === "trajectory"
                  ? "bg-accent text-surface-0 shadow-sm"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              T-1 to T+5 Drift
            </button>
          </div>
        </div>
      </div>

      {/* 4 Core Regime Cards Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(["newsDay", "nonNewsDay", "positiveGlobal", "negativeGlobal"] as const).map((key) => {
          const cfg = REGIME_CONFIG[key];
          const st: RegimeStats = regimes[key];
          const isPos = st.avgReturn >= 0;
          const Icon = cfg.icon;

          return (
            <motion.div
              key={key}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col justify-between rounded-lg border border-line bg-surface-2/30 p-3.5 hover:border-line/80 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${cfg.badgeClass}`}>
                    <Icon className="h-3 w-3" />
                    {cfg.label}
                  </span>
                  <span className="text-[11px] font-mono text-muted">
                    {st.dayCount}d ({formatNumber(st.pctOfTotal, 1)}%)
                  </span>
                </div>
                <div className="text-[11px] text-muted mt-1">{cfg.sub}</div>

                {/* Main Return & Win Rate */}
                <div className="mt-3 flex items-baseline justify-between">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Avg Return</div>
                    <div className={`text-lg font-bold font-mono ${isPos ? "text-up" : "text-down"}`}>
                      {isPos ? "+" : ""}{formatNumber(st.avgReturn, 2)}%
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Win Rate</div>
                    <div className={`text-sm font-bold font-mono ${st.winRate >= 50 ? "text-up" : "text-down"}`}>
                      {formatNumber(st.winRate, 1)}%
                    </div>
                  </div>
                </div>
              </div>

              {/* Secondary Metrics Bar */}
              <div className="mt-3 space-y-1.5 border-t border-line/50 pt-2.5 text-[11px] font-mono">
                <div className="flex justify-between text-secondary">
                  <span className="text-muted font-sans flex items-center gap-1">
                    <Volume2 className="h-3 w-3 text-rev" /> Volume Surge
                  </span>
                  <span className="font-semibold text-foreground">{formatNumber(st.volumeMultiplier, 2)}x ADV</span>
                </div>
                <div className="flex justify-between text-secondary">
                  <span className="text-muted font-sans flex items-center gap-1">
                    <Activity className="h-3 w-3 text-amber-400" /> Intraday Range
                  </span>
                  <span className="text-foreground">{formatNumber(st.avgIntradayVol, 2)}%</span>
                </div>
                <div className="flex justify-between text-secondary">
                  <span className="text-muted font-sans">Open Gap vs Drift</span>
                  <span className="text-foreground">
                    {st.avgGap >= 0 ? "+" : ""}{formatNumber(st.avgGap, 2)}% / {st.avgDrift >= 0 ? "+" : ""}{formatNumber(st.avgDrift, 2)}%
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Chart Visualizer */}
      <div className="rounded-lg border border-line bg-surface-2/20 p-4">
        {activeChartTab === "metrics" ? (
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  Regime Metric Comparison (Avg Return vs Intraday Range vs Volume Surge)
                </h3>
                <p className="text-[11px] text-muted">
                  Quantifying volatility expansion, alpha generation, and liquidity shifts across regimes
                </p>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barChartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" opacity={0.6} />
                  <XAxis dataKey="regime" stroke="#737373" fontSize={11} tickLine={false} />
                  <YAxis stroke="#737373" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#171717",
                      borderColor: "#333333",
                      borderRadius: "6px",
                      fontSize: "12px",
                      color: "#f5f5f5",
                    }}
                    formatter={(val: any, name: any) => {
                      if (name === "avgReturn") return [`${Number(val).toFixed(2)}%`, "Avg Return"];
                      if (name === "intradayVol") return [`${Number(val).toFixed(2)}%`, "Intraday Range"];
                      if (name === "volMultiplier") return [`${Number(val).toFixed(2)}x`, "Volume Multiplier"];
                      return [val, name];
                    }}
                  />
                  <ReferenceLine y={0} stroke="#525252" />
                  <Legend
                    wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                    formatter={(value) => {
                      if (value === "avgReturn") return "Avg Return (%)";
                      if (value === "intradayVol") return "Intraday Range / Volatility (%)";
                      if (value === "volMultiplier") return "Volume Multiplier (x ADV)";
                      return value;
                    }}
                  />
                  <Bar dataKey="avgReturn" fill="#38bdf8" name="avgReturn" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="intradayVol" fill="#f59e0b" name="intradayVol" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="volMultiplier" fill="#a855f7" name="volMultiplier" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  Post-Event Price Drift Trajectory (T-1 to T+5 Follow-Through)
                </h3>
                <p className="text-[11px] text-muted">
                  Cumulative price response curve tracking multi-day drift vs immediate mean-reversion
                </p>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.driftTrajectories} margin={{ top: 10, right: 15, left: -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" opacity={0.6} />
                  <XAxis dataKey="day" stroke="#737373" fontSize={11} tickLine={false} />
                  <YAxis stroke="#737373" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#171717",
                      borderColor: "#333333",
                      borderRadius: "6px",
                      fontSize: "12px",
                      color: "#f5f5f5",
                    }}
                    formatter={(val: any) => [`${Number(val).toFixed(2)}%`, ""]}
                  />
                  <ReferenceLine y={0} stroke="#525252" />
                  <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }} />
                  <Line
                    type="monotone"
                    dataKey="companyNews"
                    name="Company News Day"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="positiveGlobal"
                    name="Positive Global Day"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="negativeGlobal"
                    name="Negative Global Day"
                    stroke="#f43f5e"
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="nonNews"
                    name="Non-News Day"
                    stroke="#06b6d4"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    dot={{ r: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Actionable Quant Insights & Tactical Playbook */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {data.insights.map((ins, idx) => {
          const isWarning = ins.type === "warning";
          const isStrategy = ins.type === "strategy";
          const isInfo = ins.type === "info";
          const isPositive = ins.type === "positive";

          return (
            <div
              key={idx}
              className={`rounded-md border p-3 flex flex-col justify-between ${
                isWarning
                  ? "border-rose-500/30 bg-rose-500/5"
                  : isPositive
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : isStrategy
                  ? "border-cyan-500/30 bg-cyan-500/5"
                  : "border-amber-500/30 bg-amber-500/5"
              }`}
            >
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  {isWarning && <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />}
                  {isPositive && <Sparkles className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                  {isStrategy && <Compass className="h-3.5 w-3.5 text-cyan-400 shrink-0" />}
                  {isInfo && <Info className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                  <span>{ins.title}</span>
                </div>
                <p className="mt-1.5 text-[11px] text-secondary leading-relaxed">{ins.text}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Historical Regime Events Timeline */}
      <div className="rounded-md border border-line bg-surface-2/20 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Calendar className="h-3.5 w-3.5 text-rev" />
            Recent Classified Trading Sessions
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <Filter className="h-3 w-3 text-muted" />
            <select
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
              className="rounded border border-line bg-surface-1 px-2.5 py-1 text-[11px] font-semibold text-foreground focus:outline-none focus:border-accent cursor-pointer"
            >
              <option value="all" className="bg-surface-1 text-foreground py-1">All Regimes</option>
              <option value="news_day" className="bg-surface-1 text-foreground py-1">Company News Days</option>
              <option value="positive_global" className="bg-surface-1 text-foreground py-1">Positive Global Days</option>
              <option value="negative_global" className="bg-surface-1 text-foreground py-1">Negative Global Days</option>
              <option value="non_news_day" className="bg-surface-1 text-foreground py-1">Non-News Days</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-[11px]">
            <thead className="border-b border-line text-[10px] uppercase text-muted font-sans font-medium">
              <tr>
                <th className="py-2 px-2.5">Date</th>
                <th className="py-2 px-2.5">Regime</th>
                <th className="py-2 px-2.5 min-w-56 font-sans">News Catalyst / Top Headline</th>
                <th className="py-2 px-2.5 text-right">Close Return</th>
                <th className="py-2 px-2.5 text-right">Open Gap</th>
                <th className="py-2 px-2.5 text-right">Session Drift</th>
                <th className="py-2 px-2.5 text-right">Intraday Range</th>
                <th className="py-2 px-2.5 text-right">Vol Surge</th>
                <th className="py-2 px-2.5 text-center font-sans">News Article</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/40 text-secondary">
              {filteredEvents.slice(0, 15).map((ev, i) => {
                const regKey =
                  ev.regime === "news_day"
                    ? "newsDay"
                    : ev.regime === "non_news_day"
                    ? "nonNewsDay"
                    : ev.regime === "positive_global"
                    ? "positiveGlobal"
                    : "negativeGlobal";
                const cfg = REGIME_CONFIG[regKey];
                const isGreen = ev.returnPercent >= 0;

                return (
                  <tr key={i} className="hover:bg-surface-2/40 transition-colors group">
                    <td className="py-2 px-2.5 text-foreground font-sans whitespace-nowrap">{ev.date}</td>
                    <td className="py-2 px-2.5 font-sans whitespace-nowrap">
                      <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold border ${cfg.badgeClass}`}>
                        {cfg.label}
                      </span>
                    </td>
                    <td className="py-2 px-2.5 font-sans">
                      <div className="flex flex-col gap-0.5 max-w-sm">
                        <span className="text-xs font-medium text-foreground line-clamp-1 group-hover:text-accent transition-colors">
                          {ev.headline || `${cfg.label} event`}
                        </span>
                        {ev.source && (
                          <span className="text-[10px] text-muted flex items-center gap-1 font-sans">
                            <Newspaper className="h-2.5 w-2.5 text-rev" />
                            {ev.source}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={`py-2 px-2.5 text-right font-bold whitespace-nowrap ${isGreen ? "text-up" : "text-down"}`}>
                      {isGreen ? "+" : ""}{formatNumber(ev.returnPercent, 2)}%
                    </td>
                    <td className="py-2 px-2.5 text-right whitespace-nowrap">
                      {ev.gapPercent >= 0 ? "+" : ""}{formatNumber(ev.gapPercent, 2)}%
                    </td>
                    <td className="py-2 px-2.5 text-right whitespace-nowrap">
                      {ev.driftPercent >= 0 ? "+" : ""}{formatNumber(ev.driftPercent, 2)}%
                    </td>
                    <td className="py-2 px-2.5 text-right text-foreground whitespace-nowrap">
                      {formatNumber(ev.intradayRange, 2)}%
                    </td>
                    <td className="py-2 px-2.5 text-right font-semibold text-foreground whitespace-nowrap">
                      {formatNumber(ev.volumeMultiplier, 2)}x
                    </td>
                    <td className="py-2 px-2.5 text-center whitespace-nowrap">
                      {ev.newsUrl ? (
                        <a
                          href={ev.newsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open news article / verified Google News archive in new tab"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-line bg-surface-1 text-[11px] font-sans font-medium text-accent hover:border-accent hover:bg-accent/15 transition-all shadow-xs"
                        >
                          <span>{ev.hasDirectLink ? "Article" : "News Archive"}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-muted text-[10px]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

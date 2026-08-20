"use client";

import { motion } from "framer-motion";
import { Activity, Target, ShieldCheck, Compass, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { formatNumber, formatPercent, formatStockPrice } from "@/lib/format";
import type { KeyStats } from "@/lib/types";

interface TechnicalSignalsCardProps {
  stats: KeyStats;
}

export default function TechnicalSignalsCard({ stats }: TechnicalSignalsCardProps) {
  const currency = stats.currency || "USD";
  const rsi = stats.rsi14;
  const health = stats.healthScore || 6;
  const upside = stats.targetUpsidePercent;

  // RSI status badge color
  const getRsiBadge = (v: number | null | undefined) => {
    if (v == null) return { label: "N/A", style: "bg-surface-2 text-muted" };
    if (v >= 70) return { label: "Overbought (>70)", style: "bg-amber-500/10 text-amber-400 border-amber-500/30" };
    if (v <= 30) return { label: "Oversold (<30)", style: "bg-up/10 text-up border-up/30" };
    return { label: "Neutral Zone (30-70)", style: "bg-surface-2 text-secondary border-line" };
  };

  const rsiBadge = getRsiBadge(rsi);

  return (
    <section aria-label="Technical Analysis and Wall Street Target Signals" className="rounded-lg border border-line bg-surface-1 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-rev" aria-hidden />
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Technical Momentum & Wall Street Consensus
            </h2>
            <p className="text-xs text-muted">
              SMA50/SMA200 trend indicators, 14-day RSI, solvency health score, and analyst target upside
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Technical Trend Signal */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-md border border-line bg-surface-2/40 p-3"
        >
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-muted">
            <span className="flex items-center gap-1">
              <Compass className="h-3.5 w-3.5 text-rev" />
              Trend Momentum
            </span>
          </div>
          <div className="mt-2 text-xs font-semibold text-foreground">
            {stats.trendSignal || "Neutral Trend"}
          </div>
          <div className="mt-2 space-y-1 text-[11px] font-mono text-secondary border-t border-line/50 pt-1.5">
            <div className="flex justify-between">
              <span className="text-muted">SMA 50-Day:</span>
              <span className="text-foreground">{formatStockPrice(stats.sma50, currency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">SMA 200-Day:</span>
              <span className="text-foreground">{formatStockPrice(stats.sma200, currency)}</span>
            </div>
          </div>
        </motion.div>

        {/* Card 2: 14-Day RSI Indicator */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="rounded-md border border-line bg-surface-2/40 p-3"
        >
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-muted">
            <span>14-Day RSI Index</span>
            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono ${rsiBadge.style}`}>
              {rsiBadge.label}
            </span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-bold text-foreground">
              {rsi != null ? formatNumber(rsi, 1) : "—"}
            </span>
            <span className="text-xs text-muted font-mono">RSI (14)</span>
          </div>
          <div className="mt-2 text-[11px] text-muted">
            {rsi != null && rsi > 70
              ? "Stock is trading near upper momentum range"
              : rsi != null && rsi < 30
              ? "Stock is trading near oversold bounce territory"
              : "RSI is in standard equilibrium range"}
          </div>
        </motion.div>

        {/* Card 3: Analyst Target Price & Upside */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-md border border-line bg-surface-2/40 p-3"
        >
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-muted">
            <span className="flex items-center gap-1">
              <Target className="h-3.5 w-3.5 text-accent" />
              Analyst Target
            </span>
            {upside != null && (
              <span className={`flex items-center font-mono text-[11px] font-semibold ${upside >= 0 ? "text-up" : "text-down"}`}>
                {upside >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                {formatPercent(upside, 1)}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono text-xl font-bold text-foreground">
              {formatStockPrice(stats.targetMeanPrice, currency)}
            </span>
            <span className="text-[11px] text-muted font-mono">Consensus Target</span>
          </div>
          <div className="mt-1.5 space-y-0.5 text-[11px] font-mono text-secondary border-t border-line/50 pt-1.5 flex justify-between">
            <span>Low: {formatStockPrice(stats.targetLowPrice, currency)}</span>
            <span>High: {formatStockPrice(stats.targetHighPrice, currency)}</span>
          </div>
        </motion.div>

        {/* Card 4: Financial Health Solvency Score */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="rounded-md border border-line bg-surface-2/40 p-3"
        >
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-muted">
            <span className="flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-up" />
              Financial Solvency
            </span>
            <span className="font-mono text-[10px] font-bold text-up">Score</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-bold text-foreground">
              {health} / 9
            </span>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded border ${health >= 7 ? "bg-up/10 text-up border-up/30" : health >= 4 ? "bg-amber-500/10 text-amber-400 border-amber-500/30" : "bg-down/10 text-down border-down/30"}`}>
              {health >= 7 ? "Strong Solvency" : health >= 4 ? "Moderate Solvency" : "Cautious"}
            </span>
          </div>
          <div className="mt-2 text-[11px] text-muted">
            Evaluates balance sheet margins, leverage ratio & earnings quality
          </div>
        </motion.div>
      </div>
    </section>
  );
}

"use client";

import { motion } from "framer-motion";
import { X, Target, TrendingUp, Calendar, AlertTriangle, Sparkles, ArrowUpRight, CheckCircle2, ShieldAlert, LineChart } from "lucide-react";
import { formatNumber, formatPercent, formatStockPrice } from "@/lib/format";
import type { Nifty100TargetItem } from "@/lib/types";

interface AnalystRationaleModalProps {
  item: Nifty100TargetItem | null;
  isOpen: boolean;
  onClose: () => void;
  onAnalyzeForecast: (symbol: string) => void;
}

export default function AnalystRationaleModal({
  item,
  isOpen,
  onClose,
  onAnalyzeForecast,
}: AnalystRationaleModalProps) {
  if (!isOpen || !item) return null;

  const currency = item.currency || "INR";
  const upside = item.targetUpsidePercent;
  const isUp = upside >= 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-sm overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative w-full max-w-3xl rounded-xl border border-line bg-surface-1 p-3.5 sm:p-6 shadow-2xl terminal-scroll max-h-[92vh] overflow-y-auto"
      >
        {/* Header Bar */}
        <div className="mb-4 flex items-start justify-between gap-2 border-b border-line pb-3 sm:pb-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="font-mono text-lg sm:text-xl font-bold text-foreground">{item.symbol}</span>
              <span className="rounded border border-line px-1.5 sm:px-2 py-0.5 text-[11px] sm:text-xs text-muted">
                {item.sector}
              </span>
              <span
                className={`rounded px-1.5 sm:px-2 py-0.5 text-[11px] sm:text-xs font-semibold border ${
                  item.recommendationKey.includes("BUY")
                    ? "bg-up/10 border-up/30 text-up"
                    : item.recommendationKey === "HOLD"
                    ? "bg-amber-400/10 border-amber-400/30 text-amber-400"
                    : "bg-down/10 border-down/30 text-down"
                }`}
              >
                {item.recommendationKey}
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-semibold text-secondary mt-0.5 truncate">{item.name}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 rounded-md border border-line bg-surface-2 p-1.5 text-secondary hover:text-foreground transition-colors"
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>

        <div className="space-y-6">
          {/* Section 1: WHAT (Target Breakdown) */}
          <div className="rounded-lg border border-line bg-surface-2/40 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rev">
                <Target className="h-4 w-4" />
                WHAT — Analyst Consensus Price Target
              </span>
              <span className="text-xs text-muted font-mono">
                {item.numberOfAnalystOpinions} Analyst Opinions
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="rounded-md bg-surface-1 p-3 border border-line/60">
                <div className="text-[11px] text-muted uppercase">Current Trading Price</div>
                <div className="text-xl font-mono font-bold text-foreground mt-0.5">
                  {formatStockPrice(item.lastPrice, currency)}
                </div>
              </div>

              <div className="rounded-md bg-surface-1 p-3 border border-rev/40 bg-rev/5">
                <div className="text-[11px] text-rev font-semibold uppercase">Consensus Target Price</div>
                <div className="text-xl font-mono font-bold text-rev mt-0.5">
                  {formatStockPrice(item.targetMeanPrice, currency)}
                </div>
              </div>

              <div className="rounded-md bg-surface-1 p-3 border border-up/40 bg-up/5">
                <div className="text-[11px] text-up font-semibold uppercase">Implied Target Return</div>
                <div className="text-xl font-mono font-bold text-up mt-0.5 flex items-center gap-1">
                  <ArrowUpRight className="h-5 w-5" />
                  {formatPercent(upside, 1)}
                </div>
              </div>
            </div>

            {/* Target Range Bar */}
            <div className="space-y-1.5 pt-2 font-mono text-xs">
              <div className="flex justify-between text-muted text-[11px]">
                <span>Low: <strong className="text-foreground">{formatStockPrice(item.targetLowPrice, currency)}</strong></span>
                <span>Mean: <strong className="text-rev">{formatStockPrice(item.targetMeanPrice, currency)}</strong></span>
                <span>High: <strong className="text-up">{formatStockPrice(item.targetHighPrice, currency)}</strong></span>
              </div>
              <div className="relative h-2 w-full rounded-full bg-surface-2 overflow-hidden border border-line">
                <div className="absolute inset-y-0 left-[15%] right-[15%] bg-gradient-to-r from-line via-rev to-up rounded-full opacity-80" />
              </div>
            </div>

            <p className="text-xs text-secondary leading-relaxed pt-1 border-t border-line/50">
              {item.rationale.what}
            </p>
          </div>

          {/* Section 2: WHY (4 Fundamental Pillars) */}
          <div className="rounded-lg border border-line bg-surface-2/40 p-4 space-y-3">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent">
              <TrendingUp className="h-4 w-4" />
              WHY — Key Analyst Rationale Pillars
            </span>

            <div className="space-y-2 text-xs">
              {item.rationale.why.map((pillar, idx) => (
                <div key={idx} className="flex items-start gap-2.5 rounded-md bg-surface-1 p-2.5 border border-line/60">
                  <CheckCircle2 className="h-4 w-4 text-up shrink-0 mt-0.5" />
                  <span className="text-secondary leading-normal">{pillar}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: HOW LONG (Time Horizon) */}
          <div className="rounded-lg border border-line bg-surface-2/40 p-4 space-y-2">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
              <Calendar className="h-4 w-4 text-rev" />
              HOW LONG — Target Time Horizon
            </span>
            <p className="text-xs text-secondary font-mono bg-surface-1 p-2.5 rounded-md border border-line/60">
              {item.rationale.howLong}
            </p>
          </div>

          {/* Section 4: CATALYSTS & RISKS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Catalysts */}
            <div className="rounded-lg border border-line bg-surface-2/40 p-4 space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-up">
                <Sparkles className="h-4 w-4" />
                Key Operational Catalysts
              </span>
              <ul className="space-y-1.5 text-xs text-secondary list-disc list-inside">
                {item.rationale.catalysts.map((cat, idx) => (
                  <li key={idx} className="leading-tight">{cat}</li>
                ))}
              </ul>
            </div>

            {/* Risks */}
            <div className="rounded-lg border border-line bg-surface-2/40 p-4 space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
                <AlertTriangle className="h-4 w-4" />
                Potential Risk Factors
              </span>
              <ul className="space-y-1.5 text-xs text-secondary list-disc list-inside">
                {item.rationale.risks.map((risk, idx) => (
                  <li key={idx} className="leading-tight">{risk}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Footer Direct Action Button */}
          <div className="border-t border-line pt-4 flex items-center justify-between">
            <div className="text-xs text-muted">
              Data source: Yahoo Finance & Institutional consensus averages
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onAnalyzeForecast(item.symbol);
              }}
              className="flex items-center gap-2 rounded-md bg-rev px-5 py-2 text-xs font-bold text-background hover:bg-rev/90 transition-colors shadow-lg"
            >
              <LineChart className="h-4 w-4" />
              Analyze 4-Quarter ML Forecast
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

"use client";

import { motion } from "framer-motion";
import { DollarSign, ThumbsUp, Scale, Percent } from "lucide-react";
import { formatNumber, formatPercent } from "@/lib/format";
import type { KeyStats } from "@/lib/types";

interface ValuationConsensusPanelProps {
  stats: KeyStats;
}

export default function ValuationConsensusPanel({ stats }: ValuationConsensusPanelProps) {
  const recMean = stats.recommendationMean ?? 2.0; // 1.0 = Strong Buy, 5.0 = Sell
  const recKey = (stats.recommendationKey || "buy").toUpperCase();

  // Convert 1.0 - 5.0 rating scale to a 0% - 100% meter progress
  const meterPct = Math.max(0, Math.min(100, ((5.0 - recMean) / 4.0) * 100));

  const getValuationBadgeClass = (status?: string | null) => {
    if (!status) return "bg-surface-2 text-secondary border-line";
    if (status.includes("Discount") || status.includes("Value")) {
      return "bg-up/10 text-up border-up/30";
    }
    if (status.includes("Premium")) {
      return "bg-amber-500/10 text-amber-400 border-amber-500/30";
    }
    return "bg-rev/10 text-rev border-rev/30";
  };

  return (
    <section aria-label="Valuation Multiples & Analyst Rating Meter" className="rounded-lg border border-line bg-surface-1 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Scale className="h-5 w-5 text-accent" aria-hidden />
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Valuation Multiples & Wall Street Consensus Meter
            </h2>
            <p className="text-xs text-muted">
              P/E, Price-to-Sales, P/B, EV/EBITDA valuation multiples & analyst rating gauge
            </p>
          </div>
        </div>
        {stats.valuationStatus && (
          <span className={`px-2.5 py-1 rounded text-xs font-semibold border font-mono ${getValuationBadgeClass(stats.valuationStatus)}`}>
            {stats.valuationStatus}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left: Valuation Multiples Grid */}
        <div className="rounded-md border border-line bg-surface-2/40 p-3 space-y-2">
          <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <DollarSign className="h-4 w-4 text-rev" />
            Key Valuation Multiples
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono pt-1">
            <div className="rounded bg-surface-1 p-2 border border-line/60">
              <div className="text-[10px] text-muted uppercase">Trailing P/E</div>
              <div className="text-sm font-bold text-foreground mt-0.5">{formatNumber(stats.trailingPE, 1)}</div>
            </div>
            <div className="rounded bg-surface-1 p-2 border border-line/60">
              <div className="text-[10px] text-muted uppercase">Forward P/E</div>
              <div className="text-sm font-bold text-foreground mt-0.5">{formatNumber(stats.forwardPE, 1)}</div>
            </div>
            <div className="rounded bg-surface-1 p-2 border border-line/60">
              <div className="text-[10px] text-muted uppercase">P/S (Sales)</div>
              <div className="text-sm font-bold text-foreground mt-0.5">{formatNumber(stats.priceToSales, 1)}</div>
            </div>
            <div className="rounded bg-surface-1 p-2 border border-line/60">
              <div className="text-[10px] text-muted uppercase">P/B (Book)</div>
              <div className="text-sm font-bold text-foreground mt-0.5">{formatNumber(stats.priceToBook, 1)}</div>
            </div>
            <div className="rounded bg-surface-1 p-2 border border-line/60">
              <div className="text-[10px] text-muted uppercase">EV / EBITDA</div>
              <div className="text-sm font-bold text-foreground mt-0.5">{formatNumber(stats.enterpriseToEbitda, 1)}</div>
            </div>
            <div className="rounded bg-surface-1 p-2 border border-line/60">
              <div className="text-[10px] text-muted uppercase">Div Yield</div>
              <div className="text-sm font-bold text-up mt-0.5">
                {stats.dividendYield != null ? formatPercent(stats.dividendYield * 100, 2) : "0.00%"}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Wall Street Analyst Recommendation Meter */}
        <div className="rounded-md border border-line bg-surface-2/40 p-3 space-y-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <ThumbsUp className="h-4 w-4 text-up" />
                Wall Street Analyst Rating Consensus
              </div>
              <span className="px-2 py-0.5 rounded bg-up/10 text-up text-[11px] font-bold border border-up/30">
                {recKey}
              </span>
            </div>
            <p className="text-[11px] text-muted mt-1">
              Based on {stats.numberOfAnalystOpinions ?? "15+"} analyst opinions (Scale: 1.0 Strong Buy – 5.0 Sell)
            </p>
          </div>

          {/* Visual Rating Gauge Bar */}
          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between text-[10px] font-mono text-muted uppercase">
              <span className="text-up font-bold">Strong Buy (1.0)</span>
              <span>Hold (3.0)</span>
              <span className="text-down font-bold">Sell (5.0)</span>
            </div>
            <div className="relative h-2.5 w-full rounded-full bg-surface-2 overflow-hidden border border-line">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${meterPct}%` }}
                transition={{ duration: 0.8 }}
                className="h-full bg-gradient-to-r from-up via-amber-400 to-down rounded-full"
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-secondary pt-0.5">
              <span>Score: <strong className="text-foreground">{formatNumber(recMean, 2)}</strong></span>
              <span>Consensus: <strong className="text-foreground">{recKey}</strong></span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

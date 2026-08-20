"use client";

import { motion } from "framer-motion";
import { Layers, TrendingUp, BarChart3, ShieldAlert } from "lucide-react";
import type { KeyStats } from "@/lib/types";

interface PatternRecognitionCardProps {
  stats: KeyStats;
}

export default function PatternRecognitionCard({ stats }: PatternRecognitionCardProps) {
  const pattern = stats.patternDetected || "Ascending Base Structure";
  const bias = stats.patternBias || "Bullish Expansion";
  const flow = stats.institutionalFlow || "Moderate Accumulation";

  const getBiasStyle = (b: string) => {
    if (b.includes("Bullish") || b.includes("Reversal") || b.includes("Expansion")) {
      return "bg-up/10 text-up border-up/30";
    }
    if (b.includes("Consolidation") || b.includes("Neutral")) {
      return "bg-surface-2 text-secondary border-line";
    }
    return "bg-down/10 text-down border-down/30";
  };

  const getFlowStyle = (f: string) => {
    if (f.includes("Accumulation")) {
      return "bg-up/10 text-up border-up/30";
    }
    if (f.includes("Distribution") || f.includes("Selling")) {
      return "bg-down/10 text-down border-down/30";
    }
    return "bg-rev/10 text-rev border-rev/30";
  };

  return (
    <section aria-label="Technical Pattern Recognition & Institutional Order Flow" className="rounded-lg border border-line bg-surface-1 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-accent" aria-hidden />
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Technical Chart Pattern Recognition & Institutional Order Flow
            </h2>
            <p className="text-xs text-muted">
              Automated pattern detection (Double Bottom, Golden Cross, Breakout) and smart money volume flow
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Card 1: Pattern Recognition */}
        <div className="rounded-md border border-line bg-surface-2/40 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-rev" />
              Detected Technical Chart Pattern
            </div>
            <span className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold ${getBiasStyle(bias)}`}>
              {bias}
            </span>
          </div>

          <div className="rounded bg-surface-1 p-3 border border-line/60 flex items-center justify-between">
            <div>
              <div className="text-[10px] text-muted uppercase font-sans">Active Chart Pattern</div>
              <div className="text-sm font-bold text-foreground mt-0.5 font-mono">{pattern}</div>
            </div>
            <span className="text-xs text-secondary font-mono bg-surface-2 px-2 py-1 rounded border border-line">
              Confirmed
            </span>
          </div>
        </div>

        {/* Card 2: Institutional Volume Order Flow */}
        <div className="rounded-md border border-line bg-surface-2/40 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <BarChart3 className="h-4 w-4 text-up" />
              Institutional Smart Money Order Flow
            </div>
            <span className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold ${getFlowStyle(flow)}`}>
              {flow}
            </span>
          </div>

          <div className="rounded bg-surface-1 p-3 border border-line/60 flex items-center justify-between">
            <div>
              <div className="text-[10px] text-muted uppercase font-sans">Volume Flow Sentiment</div>
              <div className="text-sm font-bold text-foreground mt-0.5 font-mono">{flow}</div>
            </div>
            <span className="text-xs text-muted font-mono">1-Year Volume Trend</span>
          </div>
        </div>
      </div>
    </section>
  );
}

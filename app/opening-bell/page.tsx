"use client";

import AppShell from "@/components/AppShell";
import OpeningBellTerminal from "@/components/OpeningBellTerminal";
import {
  BellRing,
  Globe2,
  TrendingUp,
  ShieldCheck,
  Zap,
  BarChart3,
  Sparkles,
} from "lucide-react";

export default function OpeningBellPage() {
  return (
    <AppShell symbol="^NSEI">
      <div className="space-y-6">
        {/* Real-time Opening Bell Terminal */}
        <OpeningBellTerminal />

        {/* Institutional Pre-Market Framework Notes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-border bg-card p-4 space-y-2 shadow-xs">
            <div className="flex items-center gap-2 text-foreground font-bold text-sm font-mono">
              <Globe2 className="h-4 w-4 text-cyan-400" />
              1. Overnight Global Spillover
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Never assess Indian market opening in isolation. High beta correlation exists between Wall Street technology (Nasdaq), London FTSE 100, and Indian IT ADRs. A 1% US tech rally provides ~40-60 bps opening gap tailwind on Dalal Street.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 space-y-2 shadow-xs">
            <div className="flex items-center gap-2 text-foreground font-bold text-sm font-mono">
              <Zap className="h-4 w-4 text-amber-400" />
              2. Macroeconomic Transmission
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Every $5 drop in Brent Crude oil expands gross margins for Indian consumer paints, aviation, and oil marketing companies by 80–120 bps. Conversely, a spike in DXY or US 10-year yields triggers foreign institutional defensive rebalancing.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 space-y-2 shadow-xs">
            <div className="flex items-center gap-2 text-foreground font-bold text-sm font-mono">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              3. Positive vs Negative Filter
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Do not chase unconfirmed media noise. The News-to-Stock Impact Matrix separates routine corporate press releases from genuine institutional earnings beats, regulatory clearances, and top global brokerage upgrades.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}


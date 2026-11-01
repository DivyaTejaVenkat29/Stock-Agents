"use client";

import AppShell from "@/components/AppShell";
import TradingViewStrategyVerifier from "@/components/TradingViewStrategyVerifier";
import {
  CheckCircle2,
  Crosshair,
  ExternalLink,
  Flame,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";

export default function StrategyVerifierPage() {
  return (
    <AppShell symbol="^NSEI">
      <div className="space-y-5">
        {/* TradingView Terminal Canvas */}
        <TradingViewStrategyVerifier />

        {/* Institutional Guidelines & Risk Rules */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-border bg-card p-4 space-y-2 shadow-xs">
            <div className="flex items-center gap-2 text-foreground font-bold text-sm font-mono">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              1. Confluence Multi-Filter
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Never trade a single indicator in isolation. Single Fair Value Gaps or Order Blocks only carry 55–65% win rates. Wait for multiple models (e.g. <strong>Order Block + 0.618 Fib + 20 EMA</strong>) to align before executing.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 space-y-2 shadow-xs">
            <div className="flex items-center gap-2 text-foreground font-bold text-sm font-mono">
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              2. Directional Movement Projections
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Selecting any strategy overlays marks where the pattern formed on the chart and projects how price moves (<strong>▲ Upward expansion</strong> or <strong>▼ Downward pullback</strong>) towards the structural liquidity target.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 space-y-2 shadow-xs">
            <div className="flex items-center gap-2 text-foreground font-bold text-sm font-mono">
              <Crosshair className="h-4 w-4 text-emerald-400" />
              3. Structural Invalidation & Targets
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Every formation sets a trigger level where the setup originated, a projected target level where price is expanding to, and an invalidation level where the setup is neutralized if structure is broken.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

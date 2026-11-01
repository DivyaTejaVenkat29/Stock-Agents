"use client";

import AppShell from "@/components/AppShell";
import LiveIndexPatternCard from "@/components/LiveIndexPatternCard";
import { Crosshair, ShieldCheck, Zap, Activity } from "lucide-react";

export default function IndexPatternsPage() {
  return (
    <AppShell symbol="^NSEI">
      <div className="space-y-6">
        {/* Page Hero Banner */}
        <div className="rounded-xl border border-line bg-gradient-to-r from-surface-1 via-surface-2 to-surface-1 p-6 relative overflow-hidden shadow-lg">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-mono font-medium">
                <Crosshair className="h-3.5 w-3.5" /> Institutional Derivative Execution Engine
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
                High-Conviction Index Pattern & Order Execution
              </h1>
              <p className="text-sm text-secondary leading-relaxed">
                Automated intraday pattern detection for <strong className="text-foreground">Nifty 50</strong>, <strong className="text-foreground">Bank Nifty</strong>, and <strong className="text-foreground">Sensex</strong>. Designed under strict institutional risk controls: <strong>No forced trades</strong> on noisy sideways chop.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 shrink-0">
              <div className="rounded-lg border border-line bg-surface-1/80 p-3 text-center">
                <div className="text-[10px] text-muted uppercase font-mono">Min Risk:Reward</div>
                <div className="text-lg font-bold text-emerald-400 font-mono mt-0.5">&ge; 1:2.0</div>
              </div>
              <div className="rounded-lg border border-line bg-surface-1/80 p-3 text-center">
                <div className="text-[10px] text-muted uppercase font-mono">Confluence Gate</div>
                <div className="text-lg font-bold text-cyan-400 font-mono mt-0.5">3-Tier Math</div>
              </div>
            </div>
          </div>
        </div>

        {/* Live Index Pattern Scanner Component */}
        <LiveIndexPatternCard />

        {/* Institutional Guidelines */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-line bg-surface-1 p-4 space-y-2">
            <div className="flex items-center gap-2 text-foreground font-semibold text-sm">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              1. Strict Capital Protection
            </div>
            <p className="text-xs text-muted leading-relaxed">
              Never take a trade when the status shows <code className="text-amber-300">NO_TRADE_ZONE</code>. Waiting on the sidelines preserves 100% of your capital for clean setups.
            </p>
          </div>

          <div className="rounded-lg border border-line bg-surface-1 p-4 space-y-2">
            <div className="flex items-center gap-2 text-foreground font-semibold text-sm">
              <Zap className="h-4 w-4 text-amber-400" />
              2. Precise Trigger Confirmation
            </div>
            <p className="text-xs text-muted leading-relaxed">
              Always wait for the specified candle close condition. Entering prematurely before the candle closes turns high-probability trades into gambles.
            </p>
          </div>

          <div className="rounded-lg border border-line bg-surface-1 p-4 space-y-2">
            <div className="flex items-center gap-2 text-foreground font-semibold text-sm">
              <Activity className="h-4 w-4 text-cyan-400" />
              3. Hard Stop-Loss Enforcement
            </div>
            <p className="text-xs text-muted leading-relaxed">
              If the index spot touches the Stop-Loss price, exit the contract immediately. Never average down or hope for a turnaround in options trading.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

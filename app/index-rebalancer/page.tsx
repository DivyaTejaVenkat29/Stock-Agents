"use client";

import AppShell from "@/components/AppShell";
import IndexRebalancerTerminal from "@/components/IndexRebalancerTerminal";
import { RefreshCw, ShieldCheck, Scale, Cpu } from "lucide-react";

export default function IndexRebalancerPage() {
  return (
    <AppShell symbol="GROWWEV.NS">
      <div className="space-y-6">
        {/* Main Rebalancer Terminal */}
        <IndexRebalancerTerminal />

        {/* Institutional Methodology Architecture */}
        <div className="rounded-2xl border border-line bg-surface-1 p-6 space-y-4 shadow-lg">
          <div className="flex items-center gap-2 border-b border-line pb-3">
            <Scale className="h-5 w-5 text-cyan-400" />
            <h3 className="text-base font-bold text-foreground">
              Official NSE / Nifty Indices Semi-Annual Methodology Blueprint
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl border border-line bg-surface-2/40 space-y-2">
              <div className="flex items-center gap-2 font-bold text-foreground text-sm">
                <Cpu className="h-4 w-4 text-cyan-400" />
                1. 6-Month Free-Float Market Cap
              </div>
              <p className="text-secondary leading-relaxed">
                Rankings are not based on a single day's closing price. The algorithm averages daily free-float market capitalization over the preceding 6-month period (Cutoffs: January 31 & July 31).
              </p>
            </div>

            <div className="p-4 rounded-xl border border-line bg-surface-2/40 space-y-2">
              <div className="flex items-center gap-2 font-bold text-foreground text-sm">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                2. Liquidity & Impact Cost Filter
              </div>
              <p className="text-secondary leading-relaxed">
                A stock must trade on 100% of trading days and have an average impact cost of less than 0.50% for an order size of ₹50 Lakhs. Low-volume illiquid operators are automatically barred.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-line bg-surface-2/40 space-y-2">
              <div className="flex items-center gap-2 font-bold text-foreground text-sm">
                <RefreshCw className="h-4 w-4 text-amber-400" />
                3. Thematic Revenue Compliance
              </div>
              <p className="text-secondary leading-relaxed">
                For thematic ETFs like <strong>`GROWWEV`</strong>, if a company's EV/Automotive electronics revenue slips below 50% of its total business (e.g. HFCL), it is automatically kicked out of the index.
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

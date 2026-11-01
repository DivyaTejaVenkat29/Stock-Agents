"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, ArrowRight } from "lucide-react";
import Link from "next/link";

export default function IntradayTerminalRedirect() {
  const router = useRouter();

  useEffect(() => {
    // Seamlessly redirect to the unified Strategy Verifier terminal with the ICICI Direct strategy pre-selected
    const timer = setTimeout(() => {
      router.replace("/strategy-verifier?strategy=icici_direct_breakout");
    }, 1200);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center space-y-4">
      <div className="h-12 w-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
        <RefreshCw className="h-6 w-6 animate-spin" />
      </div>
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-foreground">
          Upgraded to Institutional Strategy Verifier
        </h2>
        <p className="text-xs text-muted-foreground max-w-md">
          The Intraday Terminal has been consolidated into the faster, TradingView Lightweight Charts Strategy Verifier with full 15m PDH &amp; 7/12 EMA ribbon indicators.
        </p>
      </div>
      <Link
        href="/strategy-verifier?strategy=icici_direct_breakout"
        className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition-all"
      >
        <span>Open Strategy Verifier</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

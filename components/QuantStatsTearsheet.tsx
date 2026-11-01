"use client";

import { useEffect, useState } from "react";
import {
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Award,
  BarChart2,
  PieChart,
  RefreshCw,
  Layers,
} from "lucide-react";
import { getApiBase } from "@/lib/apiConfig";

interface TearsheetData {
  status: string;
  initial_capital: number;
  final_equity: number;
  total_net_pnl: number;
  total_trades: number;
  metrics: {
    sharpe_ratio: number;
    sortino_ratio: number;
    calmar_ratio: number;
    max_drawdown_pct: number;
    cagr_pct: number;
    annualized_volatility_pct: number;
    value_at_risk_95_pct: number;
    conditional_cvar_95_pct: number;
    profit_factor: number;
    win_rate_pct: number;
    payoff_ratio: number;
    kelly_criterion: number;
  };
  equity_curve: Array<{ date: string; equity: number; pnl: number }>;
  drawdown_series: Array<{ date: string; drawdown_pct: number }>;
  monthly_matrix: Array<Record<string, any>>;
  symbol_attribution: Array<{
    symbol: string;
    total_pnl: number;
    trade_count: number;
    win_rate_pct: number;
  }>;
}

export default function QuantStatsTearsheet() {
  const API_BASE = getApiBase();
  const [data, setData] = useState<TearsheetData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTearsheet = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/trading-agents/tearsheet`);
      if (!res.ok) throw new Error(`HTTP ${res.status}: Failed to fetch tearsheet`);
      const json = await res.json();
      setData(json);
    } catch (e: any) {
      setError(e.message || "Failed to load QuantStats analytics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTearsheet();
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-border bg-card/40 p-8">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-6 w-6 animate-spin text-cyan-400" />
          <p className="text-xs text-muted-foreground font-mono">
            Calculating institutional risk metrics via QuantStats &amp; Pandas-TA...
          </p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-rose-300">
        <div className="flex items-center gap-2 font-bold text-sm">
          <AlertTriangle className="h-4 w-4" />
          <span>Error computing tear sheet</span>
        </div>
        <p className="mt-1 text-xs text-rose-400/80">{error}</p>
        <button
          onClick={fetchTearsheet}
          className="mt-3 rounded border border-rose-500/40 bg-rose-500/20 px-3 py-1 text-xs font-semibold hover:bg-rose-500/30"
        >
          Retry
        </button>
      </div>
    );
  }

  const m = data.metrics || ({} as any);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col gap-2 rounded-xl border border-cyan-500/30 bg-gradient-to-r from-cyan-950/30 via-slate-900 to-indigo-950/20 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-bold text-foreground">
              Institutional Risk &amp; Performance Tear Sheet
            </h2>
            <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-mono font-bold text-cyan-300 border border-cyan-500/40">
              QuantStats + Pandas-TA
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Hedge-fund standard risk attribution: Sharpe, Sortino, Tail-Risk CVaR, Drawdown Durations &amp; Capital Allocations.
          </p>
        </div>

        <button
          onClick={fetchTearsheet}
          className="flex items-center gap-1.5 self-start rounded-lg border border-border bg-card/60 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card hover:border-cyan-500/50 sm:self-center transition-all"
        >
          <RefreshCw className="h-3.5 w-3.5 text-cyan-400" />
          <span>Recalculate</span>
        </button>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <div className="rounded-xl border border-border bg-card/50 p-4">
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            Sharpe Ratio
          </div>
          <div className={`mt-1.5 text-xl font-bold font-mono ${m.sharpe_ratio >= 1.5 ? "text-emerald-400" : m.sharpe_ratio > 0 ? "text-cyan-400" : "text-rose-400"}`}>
            {m.sharpe_ratio?.toFixed(2) ?? "0.00"}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground">
            {m.sharpe_ratio >= 2.0 ? "Elite (>2.0)" : m.sharpe_ratio >= 1.0 ? "Adequate (>1.0)" : "Sub-optimal"}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card/50 p-4">
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            Sortino Ratio
          </div>
          <div className={`mt-1.5 text-xl font-bold font-mono ${m.sortino_ratio >= 1.5 ? "text-emerald-400" : m.sortino_ratio > 0 ? "text-cyan-400" : "text-rose-400"}`}>
            {m.sortino_ratio?.toFixed(2) ?? "0.00"}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground">Downside-only Vol</div>
        </div>

        <div className="rounded-xl border border-border bg-card/50 p-4">
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            Max Drawdown
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono text-rose-400">
            {m.max_drawdown_pct ? `${m.max_drawdown_pct.toFixed(2)}%` : "0.00%"}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground">Peak-to-Trough</div>
        </div>

        <div className="rounded-xl border border-border bg-card/50 p-4">
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            Profit Factor
          </div>
          <div className={`mt-1.5 text-xl font-bold font-mono ${m.profit_factor >= 1.5 ? "text-emerald-400" : "text-amber-400"}`}>
            {m.profit_factor?.toFixed(2) ?? "0.00"}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground">Gross Win / Gross Loss</div>
        </div>

        <div className="rounded-xl border border-border bg-card/50 p-4">
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            VaR (95% Daily)
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono text-amber-400">
            {m.value_at_risk_95_pct ? `${m.value_at_risk_95_pct.toFixed(2)}%` : "0.00%"}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground">Value at Risk</div>
        </div>

        <div className="rounded-xl border border-border bg-card/50 p-4">
          <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            Kelly Criterion
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono text-purple-400">
            {m.kelly_criterion ? `${(m.kelly_criterion * 100).toFixed(1)}%` : "0.0%"}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground">Optimal Bet Size</div>
        </div>
      </div>

      {/* Secondary Metrics Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card/30 p-3.5">
          <div className="text-xs text-muted-foreground">Calmar Ratio</div>
          <div className="text-base font-bold font-mono text-foreground mt-0.5">
            {m.calmar_ratio?.toFixed(2) ?? "0.00"}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card/30 p-3.5">
          <div className="text-xs text-muted-foreground">CVaR (Expected Shortfall)</div>
          <div className="text-base font-bold font-mono text-rose-400 mt-0.5">
            {m.conditional_cvar_95_pct ? `${m.conditional_cvar_95_pct.toFixed(2)}%` : "0.00%"}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card/30 p-3.5">
          <div className="text-xs text-muted-foreground">Payoff Ratio (Avg Win / Avg Loss)</div>
          <div className="text-base font-bold font-mono text-foreground mt-0.5">
            {m.payoff_ratio?.toFixed(2) ?? "0.00"}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card/30 p-3.5">
          <div className="text-xs text-muted-foreground">Annualized Volatility</div>
          <div className="text-base font-bold font-mono text-foreground mt-0.5">
            {m.annualized_volatility_pct ? `${m.annualized_volatility_pct.toFixed(2)}%` : "0.00%"}
          </div>
        </div>
      </div>

      {/* Monthly Returns Heatmap Matrix */}
      {data.monthly_matrix && data.monthly_matrix.length > 0 && (
        <div className="rounded-xl border border-border bg-card/50 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-foreground">Monthly Returns Heatmap Matrix (%)</h3>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">QuantStats Matrix</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border text-muted-foreground text-[10px]">
                  <th className="py-2 text-left">YEAR</th>
                  {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m) => (
                    <th key={m} className="py-2 text-right">{m.toUpperCase()}</th>
                  ))}
                  <th className="py-2 text-right text-foreground">YTD</th>
                </tr>
              </thead>
              <tbody>
                {data.monthly_matrix.map((row, i) => (
                  <tr key={i} className="border-b border-border/40 hover:bg-card/80">
                    <td className="py-2.5 font-bold text-foreground text-left">{row.year}</td>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((num) => {
                      const val = row[num] ?? row[String(num)];
                      if (val === null || val === undefined) {
                        return <td key={num} className="py-2.5 text-right text-muted-foreground/30">-</td>;
                      }
                      const isPos = val > 0;
                      return (
                        <td
                          key={num}
                          className={`py-2.5 text-right font-medium ${
                            isPos
                              ? "text-emerald-400 bg-emerald-500/10 rounded"
                              : val < 0
                              ? "text-rose-400 bg-rose-500/10 rounded"
                              : "text-muted-foreground"
                          }`}
                        >
                          {val > 0 ? `+${val.toFixed(1)}%` : `${val.toFixed(1)}%`}
                        </td>
                      );
                    })}
                    <td className="py-2.5 text-right font-bold text-foreground">
                      {row.eoy !== undefined ? `${row.eoy > 0 ? "+" : ""}${row.eoy}%` : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Symbol Attribution Table */}
      {data.symbol_attribution && data.symbol_attribution.length > 0 && (
        <div className="rounded-xl border border-border bg-card/50 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <PieChart className="h-4 w-4 text-purple-400" />
            <h3 className="text-sm font-bold text-foreground">Symbol P&amp;L &amp; Risk Attribution</h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border text-muted-foreground text-[10px]">
                  <th className="py-2 text-left">SYMBOL</th>
                  <th className="py-2 text-right">TOTAL TRADES</th>
                  <th className="py-2 text-right">WIN RATE</th>
                  <th className="py-2 text-right">REALIZED P&amp;L (₹)</th>
                </tr>
              </thead>
              <tbody>
                {data.symbol_attribution.map((item, i) => (
                  <tr key={i} className="border-b border-border/40 hover:bg-card/80">
                    <td className="py-2 text-left font-bold text-foreground">{item.symbol}</td>
                    <td className="py-2 text-right text-muted-foreground">{item.trade_count}</td>
                    <td className="py-2 text-right">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${item.win_rate_pct >= 50 ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}`}>
                        {item.win_rate_pct}%
                      </span>
                    </td>
                    <td className={`py-2 text-right font-bold ${item.total_pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {item.total_pnl >= 0 ? `+₹${item.total_pnl.toLocaleString()}` : `-₹${Math.abs(item.total_pnl).toLocaleString()}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}


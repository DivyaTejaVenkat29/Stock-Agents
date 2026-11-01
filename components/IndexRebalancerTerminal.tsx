"use client";

import React, { useState, useEffect } from "react";
import { 
  RefreshCw, 
  ArrowUpRight, 
  ArrowDownRight, 
  ShieldAlert, 
  CheckCircle2, 
  Calendar, 
  AlertTriangle, 
  TrendingUp, 
  TrendingDown,
  Layers,
  Sparkles,
  Info,
  DollarSign
} from "lucide-react";

interface RemovedStock {
  symbol: string;
  name: string;
  exit_date: string;
  reason: string;
  exit_rank: number;
  prev_weight: string;
  institutional_outflow_cr: number;
  tag: string;
}

interface AddedStock {
  symbol: string;
  name: string;
  entry_date: string;
  reason: string;
  entry_rank: number;
  new_weight: string;
  institutional_inflow_cr: number;
  tag: string;
}

interface WeightShift {
  symbol: string;
  name: string;
  old_weight: string;
  new_weight: string;
  delta: string;
  direction: "UP" | "DOWN";
}

interface UpcomingWatch {
  symbol: string;
  name: string;
  status: string;
  risk_factor: string;
  probability: string;
}

interface IndexAuditData {
  index_id: string;
  name: string;
  etf_ticker: string;
  description: string;
  rebalance_cycle: string;
  last_rebalance_date: string;
  next_rebalance_date: string;
  cutoff_date: string;
  summary: {
    total_removed_count: number;
    total_added_count: number;
    total_estimated_outflow_cr: number;
    total_estimated_inflow_cr: number;
    net_churn_ratio: string;
  };
  removed_stocks: RemovedStock[];
  added_stocks: AddedStock[];
  weight_shifts: WeightShift[];
  upcoming_watch: UpcomingWatch[];
}

const INDICES = [
  { id: "NIFTY_EV", name: "Nifty EV & Auto", ticker: "GROWWEV", badge: "Thematic EV" },
  { id: "NIFTY_50", name: "Nifty 50 Core", ticker: "NIFTYBEES", badge: "Flagship 50" },
  { id: "NIFTY_MANUFACTURING", name: "Manufacturing (EMS)", ticker: "MAKEINDIA", badge: "China+1" },
  { id: "NIFTY_CPSE", name: "CPSE Monopolies", ticker: "CPSEETF", badge: "High Yield" }
];

export default function IndexRebalancerTerminal() {
  const [selectedIndex, setSelectedIndex] = useState("NIFTY_EV");
  const [auditData, setAuditData] = useState<IndexAuditData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAudit = async (indexId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`http://localhost:5000/api/rebalance/audit?index=${indexId}`);
      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }
      const data = await res.json();
      setAuditData(data);
    } catch (err: any) {
      setError(err?.message || "Failed to load rebalancing audit");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAudit(selectedIndex);
  }, [selectedIndex]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Index Tabs */}
      <div className="rounded-2xl border border-line bg-surface-1 p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-line pb-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 text-xs font-bold rounded-md bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex items-center gap-1.5">
                <RefreshCw className="h-3 w-3 animate-spin" />
                SEMI-ANNUAL REBALANCING ENGINE
              </span>
              <span className="px-2 py-0.5 text-xs font-semibold rounded bg-surface-2 text-secondary">
                NSE / Nifty Indices Rules
              </span>
            </div>
            <h1 className="text-2xl font-black text-foreground mt-2 tracking-tight">
              Index Rebalancing & Churn Tracker
            </h1>
            <p className="text-xs text-secondary mt-1 max-w-2xl">
              Real-time audit of semi-annual stock replacements. Non-performing & high-debt companies are ejected, 
              while fast-growing emerging leaders are automatically included via mathematical market-cap rules.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchAudit(selectedIndex)}
              disabled={loading}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-surface-2 hover:bg-surface-3 text-foreground border border-line flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-cyan-400 ${loading ? "animate-spin" : ""}`} />
              Refresh Audit
            </button>
          </div>
        </div>

        {/* Index Selection Pills */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          {INDICES.map((idx) => {
            const isSelected = selectedIndex === idx.id;
            return (
              <button
                key={idx.id}
                onClick={() => setSelectedIndex(idx.id)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? "bg-cyan-500/10 border-cyan-500/50 shadow-lg shadow-cyan-500/10"
                    : "bg-surface-2/40 border-line hover:border-line-strong hover:bg-surface-2"
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className={`font-bold ${isSelected ? "text-cyan-400" : "text-foreground"}`}>
                    {idx.name}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-1 text-muted border border-line font-mono">
                    {idx.ticker}
                  </span>
                </div>
                <div className="text-[11px] text-secondary mt-1 flex items-center gap-1">
                  <span>Category:</span>
                  <span className="font-semibold text-foreground/80">{idx.badge}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content View */}
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface-1 p-16 text-center">
          <RefreshCw className="h-8 w-8 text-cyan-400 animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-foreground">Auditing semi-annual rebalance data...</p>
          <p className="text-xs text-secondary mt-1">Cross-referencing 6-month average free-float market cap & criteria compliance</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-8 text-center text-red-400">
          <AlertTriangle className="h-8 w-8 mx-auto mb-2" />
          <p className="text-sm font-bold">{error}</p>
        </div>
      ) : auditData ? (
        <div className="space-y-6">
          {/* Executive Stats Row */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-line bg-surface-1">
              <div className="flex items-center justify-between text-xs text-secondary mb-1">
                <span>Next Rebalance Date</span>
                <Calendar className="h-3.5 w-3.5 text-cyan-400" />
              </div>
              <div className="text-lg font-black text-foreground font-mono">
                {auditData.next_rebalance_date}
              </div>
              <div className="text-[10px] text-muted mt-1">
                Cutoff snapshot: <strong className="text-secondary">{auditData.cutoff_date}</strong>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/5">
              <div className="flex items-center justify-between text-xs text-red-400 mb-1">
                <span>Ejected Stocks (Outflows)</span>
                <TrendingDown className="h-3.5 w-3.5 text-red-400" />
              </div>
              <div className="text-lg font-black text-red-400 font-mono">
                {auditData.summary.total_removed_count} Companies
              </div>
              <div className="text-[10px] text-red-300/70 mt-1">
                Est. Selling: <strong className="text-red-400">₹{auditData.summary.total_estimated_outflow_cr} Cr</strong>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5">
              <div className="flex items-center justify-between text-xs text-emerald-400 mb-1">
                <span>Added Replacements (Inflows)</span>
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div className="text-lg font-black text-emerald-400 font-mono">
                {auditData.summary.total_added_count} Leaders
              </div>
              <div className="text-[10px] text-emerald-300/70 mt-1">
                Est. Buying: <strong className="text-emerald-400">₹{auditData.summary.total_estimated_inflow_cr} Cr</strong>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-line bg-surface-1">
              <div className="flex items-center justify-between text-xs text-secondary mb-1">
                <span>Portfolio Quality Status</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400" />
              </div>
              <div className="text-sm font-bold text-foreground">
                Automated Churn Active
              </div>
              <div className="text-[10px] text-secondary mt-1">
                Turnover: <strong className="text-cyan-400">{auditData.summary.net_churn_ratio}</strong>
              </div>
            </div>
          </div>

          {/* TWO MAIN SPLIT PANELS: REMOVED vs REPLACED */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* 🔴 RED PANEL: EJECTED / REMOVED STOCKS */}
            <div className="rounded-2xl border border-red-500/30 bg-surface-1 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-red-500/20 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-red-500/15 text-red-400">
                    <ShieldAlert className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">
                      Ejected / Removed Stocks (Outflows)
                    </h3>
                    <p className="text-[11px] text-secondary">
                      Dumped by the index due to deteriorating metrics or market-cap slide
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-red-500/15 text-red-400 border border-red-500/30">
                  {auditData.removed_stocks.length} EXCLUDED
                </span>
              </div>

              <div className="space-y-3">
                {auditData.removed_stocks.map((stock, idx) => (
                  <div 
                    key={idx}
                    className="p-4 rounded-xl border border-red-500/20 bg-red-500/5 hover:border-red-500/40 transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-foreground font-mono">
                            {stock.symbol}
                          </span>
                          <span className="text-xs text-secondary font-medium">
                            {stock.name}
                          </span>
                        </div>
                        <div className="text-[10px] text-muted flex items-center gap-2 mt-0.5">
                          <span>Exit Cycle: <strong className="text-secondary">{stock.exit_date}</strong></span>
                          <span>•</span>
                          <span>Exit Rank: <strong className="text-red-400">#{stock.exit_rank}</strong></span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs font-mono font-bold text-red-400">
                          -₹{stock.institutional_outflow_cr} Cr
                        </div>
                        <div className="text-[10px] text-muted">
                          Prev Weight: {stock.prev_weight}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-red-500/10">
                      <div className="text-xs text-secondary leading-relaxed flex items-start gap-1.5">
                        <span className="text-red-400 font-bold shrink-0">Ejection Reason:</span>
                        <span>{stock.reason}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 🟢 GREEN PANEL: ADDED / REPLACED STOCKS */}
            <div className="rounded-2xl border border-emerald-500/30 bg-surface-1 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">
                      Added / Replacement Stocks (Inflows)
                    </h3>
                    <p className="text-[11px] text-secondary">
                      Mandatorily bought by the ETF algorithm as new industry leaders
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  {auditData.added_stocks.length} INCLUDED
                </span>
              </div>

              <div className="space-y-3">
                {auditData.added_stocks.map((stock, idx) => (
                  <div 
                    key={idx}
                    className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 hover:border-emerald-500/40 transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-foreground font-mono">
                            {stock.symbol}
                          </span>
                          <span className="text-xs text-secondary font-medium">
                            {stock.name}
                          </span>
                        </div>
                        <div className="text-[10px] text-muted flex items-center gap-2 mt-0.5">
                          <span>Entry Cycle: <strong className="text-secondary">{stock.entry_date}</strong></span>
                          <span>•</span>
                          <span>Inclusion Rank: <strong className="text-emerald-400">#{stock.entry_rank}</strong></span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs font-mono font-bold text-emerald-400">
                          +₹{stock.institutional_inflow_cr} Cr
                        </div>
                        <div className="text-[10px] text-muted">
                          New Weight: <span className="text-emerald-400 font-semibold">{stock.new_weight}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-emerald-500/10">
                      <div className="text-xs text-secondary leading-relaxed flex items-start gap-1.5">
                        <span className="text-emerald-400 font-bold shrink-0">Inclusion Catalyst:</span>
                        <span>{stock.reason}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>

          {/* LOWER SECTION: Weight Shifts & Upcoming Predictor */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* Weight Shifts Table */}
            <div className="rounded-2xl border border-line bg-surface-1 p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <Layers className="h-4 w-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-foreground">
                  Internal Weightage Shifts (Capital Reallocation)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-line text-secondary text-left">
                      <th className="pb-2">Company</th>
                      <th className="pb-2">Prev Weight</th>
                      <th className="pb-2">New Weight</th>
                      <th className="pb-2 text-right">Net Shift</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/40">
                    {auditData.weight_shifts.map((w, idx) => (
                      <tr key={idx} className="hover:bg-surface-2/40">
                        <td className="py-2.5">
                          <div className="font-bold text-foreground font-mono">{w.symbol}</div>
                          <div className="text-[10px] text-muted">{w.name}</div>
                        </td>
                        <td className="py-2.5 text-secondary">{w.old_weight}</td>
                        <td className="py-2.5 font-bold text-foreground">{w.new_weight}</td>
                        <td className="py-2.5 text-right font-mono font-bold">
                          <span className={`px-2 py-0.5 rounded text-[11px] ${
                            w.direction === "UP" 
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" 
                              : "bg-red-500/15 text-red-400 border border-red-500/30"
                          }`}>
                            {w.delta}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Upcoming Rebalance Predictor */}
            <div className="rounded-2xl border border-line bg-surface-1 p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-line pb-3">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-foreground">
                  Upcoming Rebalance Radar (March 2027 Preview)
                </h3>
              </div>
              
              <div className="space-y-3">
                {auditData.upcoming_watch.map((item, idx) => {
                  const isWarning = item.status.includes("WARNING");
                  return (
                    <div 
                      key={idx}
                      className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                        isWarning 
                          ? "bg-amber-500/5 border-amber-500/20" 
                          : "bg-cyan-500/5 border-cyan-500/20"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="font-bold text-foreground flex items-center gap-1.5">
                          <span className="font-mono">{item.symbol}</span>
                          <span className="text-secondary font-normal">({item.name})</span>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          isWarning 
                            ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                            : "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"
                        }`}>
                          {item.probability.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-secondary leading-relaxed">
                        {item.risk_factor}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="p-3 rounded-xl bg-surface-2/60 border border-line text-[11px] text-secondary space-y-1">
                <div className="font-bold text-foreground flex items-center gap-1">
                  <Info className="h-3.5 w-3.5 text-cyan-400" />
                  How the Algorithm Protects Your SIP:
                </div>
                <p>
                  You do not need to read quarterly earnings or worry about corporate debt traps. 
                  Every 6 months, the index committee runs this exact quantitative code, 
                  automatically pruning lagging stocks and routing all ETF inflows into the highest-compounding winners.
                </p>
              </div>
            </div>

          </div>
        </div>
      ) : null}
    </div>
  );
}

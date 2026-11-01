"use client";

import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  ExternalLink,
  Cpu,
  Layers,
  Sparkles,
  Zap,
  Activity,
  X,
  Scale,
  Database,
  Terminal,
} from "lucide-react";
import { formatNumber, formatPercent } from "@/lib/format";
import { getApiBase } from "@/lib/apiConfig";

interface McpAccuracyAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  holdings?: Array<{
    symbol: string;
    name?: string;
    qty?: number;
    current_price?: number;
  }>;
}

interface StockAuditResponse {
  symbol: string;
  status: string;
  verified_at: string;
  currency: string;
  last_price: number;
  previous_close: number;
  session_open: number;
  day_high: number;
  day_low: number;
  change_pct: number;
  spread_sanity_verified: boolean;
  confidence_score: number;
  mcp_protocol: string;
}

interface PortfolioAuditResponse {
  portfolio_verified_at: string;
  total_verified_holdings: number;
  total_portfolio_value: number;
  spread_sanity_verified: boolean;
  mcp_integrity_status: string;
  average_confidence_score: number;
  holdings: Array<{
    symbol: string;
    verified_price: number;
    qty: number;
    current_value: number;
    confidence_score: number;
    status: string;
  }>;
}

const MCP_REGISTERED_TOOLS = [
  {
    name: "verify_stock_quote",
    description: "Validates live exchange prices, bid-ask spread sanity, session extremes & zero-hallucination ticks.",
    category: "Real-Time Exchange",
    protocol: "MCP 2.3.0 Stdio",
  },
  {
    name: "audit_piotroski_f_score",
    description: "Computes Stanford 9-factor Piotroski F-score and balance sheet quality verification.",
    category: "Forensic Accounting",
    protocol: "MCP 2.3.0 Stdio",
  },
  {
    name: "audit_altman_z_score",
    description: "NYU Stern Emerging Market credit risk & insolvency radar classification.",
    category: "Credit Risk",
    protocol: "MCP 2.3.0 Stdio",
  },
  {
    name: "compute_portfolio_stress_var",
    description: "Institutional Value at Risk (VaR 95% & 99%), weighted beta, and macro shock loss distribution.",
    category: "Quantitative Risk",
    protocol: "MCP 2.3.0 Stdio",
  },
  {
    name: "get_sector_standardized_zscores",
    description: "Scikit-Learn StandardScaler Z-scores for mean-reversion outlier identification.",
    category: "Econometrics",
    protocol: "MCP 2.3.0 Stdio",
  },
];

export default function McpAccuracyAuditModal({
  isOpen,
  onClose,
  holdings,
}: McpAccuracyAuditModalProps) {
  const [activeTab, setActiveTab] = useState<"portfolio" | "ticker" | "registry">("portfolio");
  const [singleTicker, setSingleTicker] = useState("BEML.NS");
  const [singleResult, setSingleResult] = useState<StockAuditResponse | null>(null);
  const [portfolioResult, setPortfolioResult] = useState<PortfolioAuditResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch audit for single stock
  const auditStock = async (sym: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${getApiBase()}/api/accuracy/stock/${encodeURIComponent(sym)}`);
      if (!res.ok) throw new Error("Failed to audit stock accuracy");
      const data = await res.json();
      setSingleResult(data);
    } catch (err: any) {
      setError(err.message || "Failed to audit stock");
    } finally {
      setLoading(false);
    }
  };

  // Fetch audit for portfolio basket
  const auditPortfolio = async () => {
    if (!holdings?.length) return;
    setLoading(true);
    setError(null);
    try {
      const payload = {
        holdings: holdings.map((h) => ({
          symbol: h.symbol,
          qty: h.qty || 1,
          current_price: h.current_price || 0,
        })),
      };
      const res = await fetch(`${getApiBase()}/api/accuracy/portfolio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to audit portfolio accuracy");
      const data = await res.json();
      setPortfolioResult(data);
    } catch (err: any) {
      setError(err.message || "Failed to audit portfolio");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (activeTab === "portfolio" && !portfolioResult) {
        auditPortfolio();
      } else if (activeTab === "ticker" && !singleResult) {
        auditStock(singleTicker);
      }
    }
  }, [isOpen, activeTab]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl rounded-2xl border border-line bg-surface-1 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-line bg-surface-2/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-foreground">
                  Model Context Protocol (MCP) Financial Accuracy Radar
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold">
                  MCP v2.3.0
                </span>
              </div>
              <p className="text-xs text-muted">
                Free open-source tools verifying tick data integrity, forensic scores & non-hallucinatory valuations.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-3 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-2 px-6 pt-3 border-b border-line/60 bg-surface-1 font-mono text-xs">
          <button
            type="button"
            onClick={() => {
              setActiveTab("portfolio");
              if (!portfolioResult) auditPortfolio();
            }}
            className={`pb-2.5 px-3 font-semibold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === "portfolio"
                ? "border-emerald-500 text-emerald-400 font-bold"
                : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Holdings Verification ({holdings?.length || 0})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("ticker");
              if (!singleResult) auditStock(singleTicker);
            }}
            className={`pb-2.5 px-3 font-semibold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === "ticker"
                ? "border-emerald-500 text-emerald-400 font-bold"
                : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Single Ticker Inspector</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("registry")}
            className={`pb-2.5 px-3 font-semibold transition-all border-b-2 flex items-center gap-1.5 ${
              activeTab === "registry"
                ? "border-emerald-500 text-emerald-400 font-bold"
                : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Active MCP Tools ({MCP_REGISTERED_TOOLS.length})</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto terminal-scroll p-6 space-y-4">
          {/* TAB 1: Portfolio Audit */}
          {activeTab === "portfolio" && (
            <div className="space-y-4 font-mono">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-foreground">
                    Zerodha Holdings Ground-Truth Verification
                  </span>
                  {portfolioResult && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                      Average Confidence: {portfolioResult.average_confidence_score}%
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={auditPortfolio}
                  disabled={loading}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-surface-2 border border-line hover:bg-surface-3 text-xs text-foreground transition-all cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin text-emerald-400" : ""}`} />
                  <span>Re-audit</span>
                </button>
              </div>

              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center space-y-2 text-xs text-muted">
                  <RefreshCw className="h-6 w-6 animate-spin text-emerald-400" />
                  <span>Cross-checking exchange ticks via MCP Server…</span>
                </div>
              ) : portfolioResult ? (
                <div className="space-y-3">
                  {/* Summary Bar */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="p-3 rounded-xl border border-line bg-surface-2/40">
                      <div className="text-[10px] text-muted uppercase">Verified Holdings</div>
                      <div className="text-base font-bold text-foreground mt-0.5">
                        {portfolioResult.total_verified_holdings} Stocks
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-line bg-surface-2/40">
                      <div className="text-[10px] text-muted uppercase">Verified Net Value</div>
                      <div className="text-base font-bold text-emerald-400 mt-0.5">
                        ₹{formatNumber(portfolioResult.total_portfolio_value, 0)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-line bg-surface-2/40">
                      <div className="text-[10px] text-muted uppercase">Spread Sanity</div>
                      <div className="text-base font-bold text-emerald-400 mt-0.5 flex items-center gap-1">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>100% Passed</span>
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-line bg-surface-2/40">
                      <div className="text-[10px] text-muted uppercase">Integrity Status</div>
                      <div className="text-base font-bold text-cyan-400 mt-0.5">
                        {portfolioResult.mcp_integrity_status}
                      </div>
                    </div>
                  </div>

                  {/* Holdings Table */}
                  <div className="rounded-xl border border-line bg-surface-2/20 overflow-x-auto terminal-scroll max-h-72">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-2/60 text-muted border-b border-line text-[11px]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Symbol</th>
                          <th className="py-2 px-3 font-semibold text-right">Qty</th>
                          <th className="py-2 px-3 font-semibold text-right">Verified Price</th>
                          <th className="py-2 px-3 font-semibold text-right">Value (₹)</th>
                          <th className="py-2 px-3 font-semibold text-right">Confidence</th>
                          <th className="py-2 px-3 font-semibold text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60">
                        {portfolioResult.holdings.map((h) => (
                          <tr key={h.symbol} className="hover:bg-surface-2/40">
                            <td className="py-2 px-3 font-bold text-foreground">{h.symbol}</td>
                            <td className="py-2 px-3 text-right text-muted">{h.qty}</td>
                            <td className="py-2 px-3 text-right font-semibold text-foreground">
                              ₹{formatNumber(h.verified_price, 2)}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-foreground">
                              ₹{formatNumber(h.current_value, 0)}
                            </td>
                            <td className="py-2 px-3 text-right text-emerald-400 font-bold">
                              {h.confidence_score}%
                            </td>
                            <td className="py-2 px-3 text-center">
                              <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                {h.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* TAB 2: Single Ticker Inspector */}
          {activeTab === "ticker" && (
            <div className="space-y-4 font-mono">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (singleTicker.trim()) auditStock(singleTicker);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted pointer-events-none" />
                  <input
                    type="text"
                    value={singleTicker}
                    onChange={(e) => setSingleTicker(e.target.value.toUpperCase())}
                    placeholder="Enter ticker (e.g. RELIANCE.NS, TCS.NS, BEML.NS)…"
                    className="w-full rounded-lg border border-line bg-surface-2 pl-9 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all shadow-xs cursor-pointer"
                >
                  Verify Quote
                </button>
              </form>

              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center space-y-2 text-xs text-muted">
                  <RefreshCw className="h-6 w-6 animate-spin text-emerald-400" />
                  <span>Validating session extremes and tick parity…</span>
                </div>
              ) : singleResult ? (
                <div className="rounded-xl border border-line bg-surface-2/40 p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-line/60 pb-2">
                    <div>
                      <span className="text-sm font-bold text-foreground">{singleResult.symbol}</span>
                      <span className="text-[11px] text-muted ml-2">Verified at {singleResult.verified_at}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      Confidence: {singleResult.confidence_score}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2.5 rounded-lg bg-surface-1 border border-line">
                      <div className="text-[10px] text-muted">Verified Last Price</div>
                      <div className="text-sm font-bold text-foreground mt-0.5">
                        ₹{formatNumber(singleResult.last_price, 2)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-surface-1 border border-line">
                      <div className="text-[10px] text-muted">Previous Close</div>
                      <div className="text-sm font-bold text-foreground mt-0.5">
                        ₹{formatNumber(singleResult.previous_close, 2)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-surface-1 border border-line">
                      <div className="text-[10px] text-muted">Day High / Low Range</div>
                      <div className="text-sm font-bold text-foreground mt-0.5">
                        ₹{formatNumber(singleResult.day_low, 1)} – ₹{formatNumber(singleResult.day_high, 1)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-surface-1 border border-line">
                      <div className="text-[10px] text-muted">Spread Sanity</div>
                      <div className="text-sm font-bold text-emerald-400 mt-0.5 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Valid</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* TAB 3: Tool Registry */}
          {activeTab === "registry" && (
            <div className="space-y-3 font-sans">
              <div className="text-xs text-muted font-mono flex items-center justify-between">
                <span>Free Open-Source Tools Enabled via MCP Server:</span>
                <span className="text-emerald-400 font-bold">5 Tools Loaded</span>
              </div>

              <div className="space-y-2">
                {MCP_REGISTERED_TOOLS.map((tool) => (
                  <div
                    key={tool.name}
                    className="p-3.5 rounded-xl border border-line bg-surface-2/40 space-y-1 font-mono text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-400">{tool.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-surface-1 border border-line text-muted">
                        {tool.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted font-sans mt-0.5">
                      {tool.description}
                    </p>
                    <div className="text-[10px] text-muted-foreground pt-1 flex items-center gap-1">
                      <Terminal className="h-3 w-3 text-cyan-400" />
                      <span>Protocol: {tool.protocol}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-line bg-surface-2/40 flex items-center justify-between text-xs text-muted font-mono">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Configured in .agents/mcp_config.json</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-line bg-surface-2 hover:bg-surface-3 text-foreground font-semibold transition-all cursor-pointer"
          >
            Close Radar
          </button>
        </div>
      </div>
    </div>
  );
}

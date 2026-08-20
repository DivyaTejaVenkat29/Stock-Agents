"use client";

import { motion } from "framer-motion";
import { Users, ExternalLink, TrendingUp, TrendingDown } from "lucide-react";
import { formatMoney, formatNumber, formatPercent, formatStockPrice } from "@/lib/format";
import type { PeerBenchmarkBundle } from "@/lib/types";

interface PeerComparisonProps {
  peersData: PeerBenchmarkBundle | null;
  loading: boolean;
  onSelectTicker: (symbol: string) => void;
}

export default function PeerComparison({ peersData, loading, onSelectTicker }: PeerComparisonProps) {
  if (loading) {
    return (
      <section className="rounded-lg border border-line bg-surface-1 p-4 animate-pulse">
        <div className="h-4 w-48 bg-surface-2 rounded mb-3" />
        <div className="h-32 bg-surface-2/50 rounded" />
      </section>
    );
  }

  if (!peersData || !peersData.peers || peersData.peers.length === 0) return null;

  const target = peersData.targetStats;
  const currency = target.currency || "USD";
  const allRows = [target, ...peersData.peers];

  return (
    <section aria-label="Peer Benchmark Comparison" className="rounded-lg border border-line bg-surface-1 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-accent" aria-hidden />
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Sector Peer Benchmark Comparison ({peersData.sector})
            </h2>
            <p className="text-xs text-muted">
              Side-by-side metrics: {target.symbol} vs top sector competitors
            </p>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto terminal-scroll">
        <table className="w-full text-left text-xs">
          <thead className="bg-surface-2 text-muted font-medium">
            <tr>
              <th className="py-2 px-3 font-medium">Company</th>
              <th className="py-2 px-3 font-medium">Last Price</th>
              <th className="py-2 px-3 font-medium">Market Cap</th>
              <th className="py-2 px-3 font-medium">P/E Ratio</th>
              <th className="py-2 px-3 font-medium">Rev Growth</th>
              <th className="py-2 px-3 font-medium">Profit Margin</th>
              <th className="py-2 px-3 font-medium">Beta</th>
              <th className="py-2 px-3 font-medium">Analyst Target</th>
            </tr>
          </thead>
          <tbody className="font-mono divide-y divide-line/40">
            {allRows.map((stock) => {
              const isTarget = stock.symbol === target.symbol;
              return (
                <tr
                  key={stock.symbol || "unknown"}
                  className={`hover:bg-surface-2/60 transition-colors ${
                    isTarget ? "bg-accent/5 font-semibold text-foreground" : "text-secondary"
                  }`}
                >
                  <td className="py-2 px-3">
                    <button
                      type="button"
                      onClick={() => stock.symbol && onSelectTicker(stock.symbol)}
                      className="flex items-center gap-1.5 hover:text-rev transition-colors group"
                    >
                      <span className="font-bold text-foreground group-hover:text-rev">{stock.symbol}</span>
                      <span className="text-[11px] text-muted truncate max-w-[120px] sm:max-w-[160px]">
                        {stock.shortName}
                      </span>
                      {isTarget && (
                        <span className="rounded bg-rev/10 px-1 py-0.2 text-[10px] text-rev border border-rev/30">
                          Active
                        </span>
                      )}
                      {!isTarget && <ExternalLink className="h-3 w-3 text-muted group-hover:text-rev opacity-0 group-hover:opacity-100" />}
                    </button>
                  </td>
                  <td className="py-2 px-3 text-foreground">{formatStockPrice(stock.lastPrice, stock.currency || currency)}</td>
                  <td className="py-2 px-3">{formatMoney(stock.marketCap, stock.currency || currency, 1)}</td>
                  <td className="py-2 px-3">{formatNumber(stock.trailingPE, 1)}</td>
                  <td className="py-2 px-3">
                    {stock.revenueGrowth != null ? (
                      <span className={`px-1.5 py-0.5 rounded text-[11px] font-medium border ${stock.revenueGrowth >= 0 ? "bg-up/10 text-up border-up/20" : "bg-down/10 text-down border-down/20"}`}>
                        {formatPercent(stock.revenueGrowth * 100)}
                      </span>
                    ) : "—"}
                  </td>
                  <td className="py-2 px-3">
                    {stock.profitMargins != null ? (
                      <span className={`px-1.5 py-0.5 rounded text-[11px] font-medium border ${stock.profitMargins >= 0 ? "bg-up/10 text-up border-up/20" : "bg-down/10 text-down border-down/20"}`}>
                        {formatPercent(stock.profitMargins * 100)}
                      </span>
                    ) : "—"}
                  </td>
                  <td className="py-2 px-3">{formatNumber(stock.beta, 2)}</td>
                  <td className="py-2 px-3 text-foreground">
                    {stock.targetMeanPrice != null ? formatStockPrice(stock.targetMeanPrice, stock.currency || currency) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

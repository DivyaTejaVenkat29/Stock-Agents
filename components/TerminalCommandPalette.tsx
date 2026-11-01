"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Command,
  Crosshair,
  ArrowRight,
  TrendingUp,
  Flame,
  ShieldCheck,
  ShieldAlert,
  Bot,
  Layers,
  Sparkles,
  Zap,
  BarChart2,
  Calendar,
  Wallet,
  Compass,
  FileText,
  Sliders,
  X,
} from "lucide-react";
import { searchStockDirectory, STOCK_DIRECTORY } from "@/lib/stockDirectory";

interface QuickActionItem {
  id: string;
  category: "Navigation" | "Analytical Tool" | "Stock Ticker";
  title: string;
  subtitle: string;
  icon: any;
  badge?: string;
  action: () => void;
}

export default function TerminalCommandPalette() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Global Ctrl+K / Cmd+K listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const defaultActions: QuickActionItem[] = useMemo(() => [
    {
      id: "nav_forecast",
      category: "Navigation",
      title: "Main Stock Forecast Terminal",
      subtitle: "Multi-horizon revenue/EPS ML regression & candlestick chart",
      icon: TrendingUp,
      badge: "ML",
      action: () => { router.push("/"); setIsOpen(false); },
    },
    {
      id: "nav_heatmap_plotly",
      category: "Analytical Tool",
      title: "Standardized Sector Chart (Plotly)",
      subtitle: "Z-score normalized stock price trajectories across NSE sectors",
      icon: Flame,
      badge: "PLOTLY",
      action: () => { router.push("/heatmap"); setIsOpen(false); },
    },
    {
      id: "nav_stress_test",
      category: "Analytical Tool",
      title: "Monte Carlo VaR & Macro Stress Tester",
      subtitle: "Simulate 1,000 portfolio paths, crude spikes & rate hike shocks",
      icon: ShieldAlert,
      badge: "VaR",
      action: () => { router.push("/portfolio-research"); setIsOpen(false); },
    },
    {
      id: "nav_piotroski",
      category: "Analytical Tool",
      title: "Piotroski 9-Factor & Altman Z-Score Screener",
      subtitle: "Forensic fundamental health audit & insolvency radar",
      icon: ShieldCheck,
      badge: "AUDIT",
      action: () => { router.push("/quarterly-screener"); setIsOpen(false); },
    },
    {
      id: "nav_catalyst_sim",
      category: "Analytical Tool",
      title: "News Catalyst Impact Predictor",
      subtitle: "Simulate supply chain ripple effects for breaking headlines",
      icon: Zap,
      badge: "QUANT",
      action: () => { router.push("/news-analysis"); setIsOpen(false); },
    },
    {
      id: "tool_mcp_accuracy",
      category: "Analytical Tool",
      title: "Model Context Protocol (MCP) Accuracy Radar",
      subtitle: "Verify real-time tick accuracy, bid-ask spread sanity & forensic scores",
      icon: ShieldCheck,
      badge: "MCP 2.3",
      action: () => { router.push("/portfolio-research"); setIsOpen(false); },
    },
    {
      id: "nav_portfolio_zerodha",
      category: "Navigation",
      title: "Portfolio Valuation Hub (Zerodha)",
      subtitle: "Scan holdings for High Valuation froth vs Deep Value compounding",
      icon: Wallet,
      badge: "VALUATION",
      action: () => { router.push("/portfolio-research"); setIsOpen(false); },
    },
    {
      id: "nav_trading_agents",
      category: "Navigation",
      title: "Autonomous Multi-Agent Trading Desk",
      subtitle: "Macro, Fundamental, Sentiment, Risk & Execution agents",
      icon: Bot,
      badge: "AGENTS",
      action: () => { router.push("/trading-agents"); setIsOpen(false); },
    },
    {
      id: "nav_strategy_verifier",
      category: "Analytical Tool",
      title: "Strategy Truth Verifier (StratTruth)",
      subtitle: "Verify SMC, Order Blocks, FVGs & Chart Patterns on live Indian charts",
      icon: Crosshair,
      badge: "TRUTH LOG",
      action: () => { router.push("/strategy-verifier"); setIsOpen(false); },
    },
    {
      id: "nav_ipo",
      category: "Navigation",
      title: "Mainboard & SME IPO Analyzer",
      subtitle: "Live GMP tracker, subscription radar & listing verdict",
      icon: Sparkles,
      badge: "IPO",
      action: () => { router.push("/ipo-analyzer"); setIsOpen(false); },
    },
  ], [router]);

  // Search results combining directory stocks + actions
  const results = useMemo(() => {
    if (!query.trim()) return defaultActions;

    const matchedActions = defaultActions.filter(
      (a) =>
        a.title.toLowerCase().includes(query.toLowerCase()) ||
        a.subtitle.toLowerCase().includes(query.toLowerCase()) ||
        a.badge?.toLowerCase().includes(query.toLowerCase())
    );

    const stockMatches = searchStockDirectory(query).slice(0, 8).map((st) => ({
      id: `stock_${st.symbol}`,
      category: "Stock Ticker" as const,
      title: `${st.symbol} · ${st.name}`,
      subtitle: `${st.sector} · ${st.exchange} Listed`,
      icon: TrendingUp,
      badge: st.exchange,
      action: () => {
        router.push(`/?symbol=${encodeURIComponent(st.symbol)}`);
        setIsOpen(false);
      },
    }));

    return [...matchedActions, ...stockMatches];
  }, [query, defaultActions, router]);

  // Keyboard navigation inside modal
  const handleKeyDownInList = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === "Enter" && results[selectedIndex]) {
      e.preventDefault();
      results[selectedIndex].action();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
      onClick={() => setIsOpen(false)}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-line bg-surface-1 shadow-2xl overflow-hidden font-sans"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDownInList}
      >
        {/* Search Header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-line bg-surface-2/50">
          <Search className="h-5 w-5 text-accent shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Type a stock ticker (e.g. RELIANCE, TCS) or command (e.g. Monte Carlo, Plotly)..."
            className="w-full bg-transparent text-sm sm:text-base font-mono text-foreground placeholder:text-muted focus:outline-none"
          />
          <div className="flex items-center gap-1 shrink-0 text-[10px] font-mono text-muted bg-surface-1 border border-line px-1.5 py-0.5 rounded">
            <span>ESC</span>
          </div>
        </div>

        {/* Results List */}
        <div ref={listRef} className="max-h-[380px] overflow-y-auto terminal-scroll p-2 space-y-1">
          {results.length === 0 ? (
            <div className="py-8 text-center text-xs font-mono text-muted">
              No matching tickers or commands found for &ldquo;{query}&rdquo;
            </div>
          ) : (
            results.map((item, idx) => {
              const isSelected = selectedIndex === idx;
              const Icon = item.icon;

              return (
                <div
                  key={item.id}
                  onClick={item.action}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all ${
                    isSelected
                      ? "bg-accent/15 border border-accent/40 shadow-xs"
                      : "hover:bg-surface-2/60 border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <div className={`p-2 rounded-lg border ${
                      isSelected
                        ? "bg-accent text-background border-accent"
                        : "bg-surface-2 text-muted border-line"
                    }`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs sm:text-sm font-bold truncate ${
                          isSelected ? "text-accent" : "text-foreground"
                        }`}>
                          {item.title}
                        </span>
                        {item.badge && (
                          <span className="rounded bg-surface-2 px-1.5 py-0.2 text-[10px] font-mono font-bold text-muted border border-line uppercase">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className={`shrink-0 flex items-center gap-1 text-[11px] font-mono ${
                    isSelected ? "text-accent" : "text-muted opacity-40"
                  }`}>
                    <span>Enter</span>
                    <ArrowRight className="h-3 w-3" />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-line bg-surface-2/30 text-[11px] font-mono text-muted">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>ESC Close</span>
          </div>
          <span className="text-accent font-bold">QF-Terminal Global Palette</span>
        </div>
      </div>
    </div>
  );
}

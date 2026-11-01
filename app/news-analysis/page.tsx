"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Calendar,
  Compass,
  Flame,
  Globe2,
  HelpCircle,
  Layers,
  Search,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PageFilterBar from "@/components/filters/PageFilterBar";
import NewsRegimeAnalysisPanel from "@/components/NewsRegimeAnalysisPanel";
import { NewsAudioDebrief } from "@/components/NewsAudioDebrief";
import CatalystImpactSimulator from "@/components/CatalystImpactSimulator";
import { fetchNews, fetchNewsRegimes, fetchPostMarketDebriefs, fetchStock } from "@/lib/api";
import { formatNumber, formatPercent, formatStockPrice } from "@/lib/format";
import type { NewsBundle, NewsRegimeAnalysisResponse, StockBundle } from "@/lib/types";

const POPULAR_INDIAN_STOCKS = [
  { symbol: "RELIANCE.NS", name: "Reliance Industries", sector: "Energy / Conglomerate" },
  { symbol: "TCS.NS", name: "Tata Consultancy Services", sector: "IT Services" },
  { symbol: "HDFCBANK.NS", name: "HDFC Bank", sector: "Banking" },
  { symbol: "INFY.NS", name: "Infosys", sector: "IT Services" },
  { symbol: "ICICIBANK.NS", name: "ICICI Bank", sector: "Banking" },
  { symbol: "TITAN.NS", name: "Titan Company", sector: "Jewellery & Lifestyle" },
  { symbol: "TMCV.NS", name: "Tata Motors", sector: "Automotive" },
  { symbol: "SBIN.NS", name: "State Bank of India", sector: "PSU Banking" },
  { symbol: "BHARTIARTL.NS", name: "Bharti Airtel", sector: "Telecom" },
  { symbol: "ITC.NS", name: "ITC Ltd", sector: "FMCG" },
  { symbol: "LT.NS", name: "Larsen & Toubro", sector: "Infrastructure" },
  { symbol: "NVDA", name: "NVIDIA Corp", sector: "Semiconductors (US)" },
  { symbol: "AAPL", name: "Apple Inc", sector: "Consumer Tech (US)" },
];

export default function NewsRegimesPage() {
  const router = useRouter();
  const [symbol, setSymbol] = useState("RELIANCE.NS");
  const [searchInput, setSearchInput] = useState("");
  const [regimesData, setRegimesData] = useState<NewsRegimeAnalysisResponse | null>(null);
  const [stockBundle, setStockBundle] = useState<StockBundle | null>(null);
  const [newsBundle, setNewsBundle] = useState<NewsBundle | null>(null);
  const [postMarketDebriefs, setPostMarketDebriefs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (sym: string) => {
    setLoading(true);
    setError(null);
    try {
      const [regRes, stockRes, newsRes, debriefsRes] = await Promise.allSettled([
        fetchNewsRegimes(sym),
        fetchStock(sym),
        fetchNews(sym),
        fetchPostMarketDebriefs(sym),
      ]);

      if (regRes.status === "fulfilled") {
        setRegimesData(regRes.value);
      } else {
        const reason = (regRes.reason as any)?.message || "Failed to fetch news regime analytics.";
        setError(reason);
      }

      if (stockRes.status === "fulfilled") {
        setStockBundle(stockRes.value);
      }

      if (newsRes.status === "fulfilled") {
        setNewsBundle(newsRes.value);
      } else {
        setNewsBundle(null);
      }

      if (debriefsRes.status === "fulfilled") {
        setPostMarketDebriefs(debriefsRes.value?.debriefs || []);
      } else {
        setPostMarketDebriefs([]);
      }
    } catch {
      setError("An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(symbol);
  }, [symbol, loadData]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      const sym = searchInput.trim().toUpperCase();
      setSymbol(sym);
      setSearchInput("");
    }
  };

  const selectStock = (sym: string) => {
    setSymbol(sym);
  };

  const stats = stockBundle?.stats;
  const currency = stats?.currency || (symbol.includes(".NS") || symbol.includes(".BO") ? "INR" : "USD");

  return (
    <AppShell
      symbol={symbol}
      onSearch={(sym) => setSymbol(sym)}
    >
      <div className="space-y-4">
        {/* Page Title & Bluechips Strip */}
        <div className="flex flex-col gap-3 border-b border-border pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-foreground flex items-center gap-2">
                <Globe2 className="h-5 w-5 text-accent" />
                <span>4-Regime News & Macro Volatility Analyzer</span>
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Quantify alpha on Company News vs Non-News vs Positive/Negative Global Macro trading sessions
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href={`/?symbol=${encodeURIComponent(symbol)}`}
                className="flex items-center gap-1.5 rounded-md bg-rev px-3 py-1.5 text-xs font-bold text-background hover:bg-rev/90 transition-all shadow-xs"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Open in Forecast Terminal</span>
              </Link>
            </div>
          </div>

        {/* Page-Specific Filter Bar */}
        <PageFilterBar
          title="Stock & Catalyst Selector"
          badgeCount={POPULAR_INDIAN_STOCKS.length}
          badgeLabel="tracked bluechips"
          searchValue={searchInput}
          onSearchChange={setSearchInput}
          searchPlaceholder="Search ticker to analyze (e.g. RELIANCE, TCS, AAPL)…"
          hasActiveFilters={Boolean(searchInput || symbol !== "RELIANCE.NS")}
          onResetFilters={() => {
            setSearchInput("");
            setSymbol("RELIANCE.NS");
          }}
          actions={
            <form onSubmit={handleSearchSubmit}>
              <button
                type="submit"
                className="h-8 rounded-lg bg-accent/20 hover:bg-accent/30 text-accent font-semibold px-3 text-xs transition-colors border border-accent/30"
              >
                Analyze Stock
              </button>
            </form>
          }
        >
          {/* Quick Bluechip Pills */}
          <div className="flex items-center gap-1 overflow-x-auto terminal-scroll py-0.5 max-w-lg">
            {POPULAR_INDIAN_STOCKS.slice(0, 7).map((st) => (
              <button
                key={st.symbol}
                type="button"
                onClick={() => selectStock(st.symbol)}
                className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-mono transition-all ${
                  symbol === st.symbol
                    ? "border-accent bg-accent/20 text-accent font-bold shadow-xs"
                    : "border-border bg-surface-2/60 text-muted-foreground hover:border-accent/40 hover:text-foreground"
                }`}
              >
                {st.symbol.replace(".NS", "")}
              </button>
            ))}
          </div>
        </PageFilterBar>
      </div>

        {/* 🎙️ AI Morning Audio Debrief & Voice Commentary */}
        <NewsAudioDebrief
          symbol={symbol}
          companyName={stats?.shortName || symbol}
          stats={stats}
          regimesData={regimesData}
          newsArticles={newsBundle?.articles}
          earningsHistory={stockBundle?.earningsHistory}
          quarters={stockBundle?.quarters}
          postMarketDebriefs={postMarketDebriefs}
          isLoadingNews={loading}
        />

        {/* Header Ticker Card */}
        {stats && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-surface-1 p-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-foreground">
                  {stats.shortName || symbol}
                </h1>
                <span className="font-mono text-xs text-muted font-semibold bg-surface-2 px-2 py-0.5 rounded border border-line">
                  {symbol}
                </span>
                <span className="rounded bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent border border-accent/20">
                  {stats.sector || "Equities"}
                </span>
              </div>
              <p className="text-xs text-muted mt-1">
                {stats.industry ? `${stats.industry} · ` : ""}
                Currency: <span className="font-mono text-secondary font-semibold">{currency}</span>
              </p>
            </div>

            <div className="flex items-center gap-6">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Last Price</div>
                <div className="text-xl font-bold font-mono text-foreground">
                  {formatStockPrice(stats.lastPrice, currency)}
                </div>
              </div>
              {stats.changePercent != null && (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted font-medium">Day Change</div>
                  <div
                    className={`text-sm font-bold font-mono ${stats.changePercent >= 0 ? "text-up" : "text-down"
                      }`}
                  >
                    {stats.changePercent >= 0 ? "+" : ""}
                    {formatPercent(stats.changePercent)}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-down/40 bg-down/10 p-4 text-sm text-down">
            {error} — Please verify the ticker symbol (e.g. RELIANCE.NS, TCS.NS, AAPL).
          </div>
        )}

        {/* The 4 Regime Analysis Interactive Panel */}
        <NewsRegimeAnalysisPanel data={regimesData} loading={loading} />

        {/* Real-Time Catalyst Impact Predictor & Supply Chain Ripple Engine */}
        <CatalystImpactSimulator />

        {/* Educational Institutional Regime Taxonomy Section */}
        <section className="rounded-lg border border-line bg-surface-1 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-line pb-3">
            <Layers className="h-5 w-5 text-rev" />
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Institutional Regime Framework & Taxonomy
              </h2>
              <p className="text-xs text-muted">
                How quantitative desks classify price movement patterns and structural liquidity anomalies
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 pt-1">
            <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 space-y-1.5">
              <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5" /> 1. Company News Day
              </div>
              <p className="text-[11px] text-secondary leading-relaxed">
                Driven by fundamental alpha (earnings releases, deal wins, regulatory approvals). Characterized by opening price discovery gaps, heavy institutional volume ($2\times-4\times$ ADV), and Post-Earnings Announcement Drift (PEAD) across 3–5 trading days.
              </p>
            </div>

            <div className="rounded-md border border-cyan-500/30 bg-cyan-500/5 p-3 space-y-1.5">
              <div className="text-xs font-bold text-cyan-400 flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5" /> 2. Non-News Day
              </div>
              <p className="text-[11px] text-secondary leading-relaxed">
                Quiet sessions dominated by retail noise and market maker inventory. Volatility contracts significantly. Prices respect technical channels, moving averages, and VWAP support/resistance with strong mean-reverting tendencies.
              </p>
            </div>

            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1.5">
              <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5" /> 3. Positive Global Day
              </div>
              <p className="text-[11px] text-secondary leading-relaxed">
                Global Risk-On tailwind triggered by overnight US/Asian rallies, interest rate cuts, cooling inflation, or FII foreign capital inflows. High beta stocks outperform with sustained upward intraday continuation.
              </p>
            </div>

            <div className="rounded-md border border-rose-500/30 bg-rose-500/5 p-3 space-y-1.5">
              <div className="text-xs font-bold text-rose-400 flex items-center gap-1.5">
                <TrendingDown className="h-3.5 w-3.5" /> 4. Negative Global Day
              </div>
              <p className="text-[11px] text-secondary leading-relaxed">
                Systematic risk-off shocks (geopolitical conflict, crude oil spikes, inflation spikes, FII dumping). Cross-stock correlation approaches 1.0 as market makers widen spreads, leading to rapid opening gap-downs.
              </p>
            </div>
          </div>
        </section>

        <footer className="border-t border-line py-3 text-center text-[11px] text-muted">
          QF·Terminal · Live Market Analytics & News Regime Engine · NSE/BSE & Global Equities
        </footer>
      </div>
    </AppShell>
  );
}

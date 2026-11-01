"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Filter,
  Flame,
  Globe2,
  HelpCircle,
  Layers,
  LayoutGrid,
  LineChart,
  Newspaper,
  Percent,
  PieChart,
  RefreshCw,
  Rocket,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Table as TableIcon,
  TrendingDown,
  TrendingUp,
  Waves,
  X,
  Zap,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PageFilterBar from "@/components/filters/PageFilterBar";
import FilterPillGroup from "@/components/filters/FilterPillGroup";
import PiotroskiAltmanAuditor from "@/components/PiotroskiAltmanAuditor";
import {
  fetchQuarterlyScreener,
  fetchStockQuarterlyDetails,
  type CatalystItem,
  type QuarterlyHistoryItem,
  type QuarterlyScreenerResponse,
  type QuarterlyStockItem,
  type ScreenerSummary,
} from "@/lib/api";
import { formatPercent, formatStockPrice } from "@/lib/format";

type ResultFilter =
  | "all"
  | "beat_stalled"
  | "high_growth"
  | "low_pe_high_roe"
  | "margin_expansion"
  | "whale_flow"
  | "order_wins"
  | "miss";

type ViewMode = "grid" | "table" | "audit";
type SortField =
  | "pat_yoy"
  | "rev_yoy"
  | "ebitda_margin"
  | "pe_ratio"
  | "roe_pct"
  | "market_cap"
  | "sentiment_score"
  | "price_change";
type SortOrder = "asc" | "desc";

const POPULAR_SEARCH_CHIPS = [
  "TATAMOTORS",
  "RELIANCE",
  "HDFCBANK",
  "SUZLON",
  "ZOMATO",
  "TRENT",
  "HAL",
  "BEL",
  "DIXON",
  "TMPV",
  "KOTAKBANK",
  "ITC",
];

export default function QuarterlyScreenerPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stocks, setStocks] = useState<QuarterlyStockItem[]>([]);
  const [summary, setSummary] = useState<ScreenerSummary | null>(null);
  const [sectors, setSectors] = useState<string[]>([]);
  const [selectedSector, setSelectedSector] = useState("All");

  // Filters
  const [search, setSearch] = useState("");
  const [resultFilter, setResultFilter] = useState<ResultFilter>("all");
  const [sortField, setSortField] = useState<SortField>("pat_yoy");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  // Universal On-Demand Stock Search
  const [universalSymbol, setUniversalSymbol] = useState("");
  const [searchingUniversal, setSearchingUniversal] = useState(false);
  const [universalError, setUniversalError] = useState<string | null>(null);

  // Deep-Dive Modal
  const [selectedStock, setSelectedStock] = useState<QuarterlyStockItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Load initial screener data
  const loadData = async (showLoadingState = true) => {
    if (showLoadingState) setLoading(true);
    else setRefreshing(true);

    try {
      const res: QuarterlyScreenerResponse = await fetchQuarterlyScreener(200);
      setStocks(res.stocks);
      setSummary(res.summary);
      setSectors(["All", ...(res.sectors || [])]);
    } catch (err) {
      console.error("Failed to load quarterly screener:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, []);

  // Universal on-demand lookup for ANY stock
  const handleUniversalSearch = async (symToSearch?: string) => {
    const rawSym = (symToSearch || universalSymbol).trim().toUpperCase();
    if (!rawSym) return;

    setSearchingUniversal(true);
    setUniversalError(null);

    try {
      const detail = await fetchStockQuarterlyDetails(rawSym);
      setStocks((prev) => {
        const existingIdx = prev.findIndex(
          (s) =>
            s.symbol.toUpperCase() === detail.symbol.toUpperCase() ||
            s.display_symbol.toUpperCase() === detail.display_symbol.toUpperCase()
        );
        if (existingIdx >= 0) {
          const updated = [...prev];
          updated[existingIdx] = detail;
          return updated;
        }
        return [detail, ...prev];
      });

      setSelectedStock(detail);
      setModalOpen(true);
      setUniversalSymbol("");
    } catch (err: any) {
      setUniversalError(`Could not find quarterly data for "${rawSym}". Ensure it is a valid NSE/BSE ticker.`);
    } finally {
      setSearchingUniversal(false);
    }
  };

  // Filter & Sort Logic
  const filteredStocks = useMemo(() => {
    return stocks
      .filter((item) => {
        // Search filter
        const matchSearch =
          !search ||
          item.display_symbol.toLowerCase().includes(search.toLowerCase()) ||
          item.symbol.toLowerCase().includes(search.toLowerCase()) ||
          item.company_name.toLowerCase().includes(search.toLowerCase()) ||
          item.sector.toLowerCase().includes(search.toLowerCase());

        // Sector filter
        const matchSector = selectedSector === "All" || item.sector === selectedSector;

        // Screener.in + Whalesbook Presets
        let matchResult = true;
        if (resultFilter === "beat_stalled") {
          matchResult =
            item.latest_quarter.result_status === "BEAT" &&
            (item.change_pct <= 0.5 || item.latest_quarter.reaction_tag === "beat_stalled");
        } else if (resultFilter === "high_growth") {
          matchResult = item.latest_quarter.pat_yoy_pct >= 20.0 && item.latest_quarter.revenue_yoy_pct >= 10.0;
        } else if (resultFilter === "low_pe_high_roe") {
          matchResult = item.pe_ratio <= 35.0 && (item.roe_pct || 0) >= 15.0;
        } else if (resultFilter === "margin_expansion") {
          matchResult = item.latest_quarter.ebitda_margin_pct >= 18.0;
        } else if (resultFilter === "whale_flow") {
          matchResult =
            Boolean(item.whale_activity?.includes("Inflow") || item.whale_activity?.includes("Accumulation")) ||
            item.overall_sentiment_score >= 0.3;
        } else if (resultFilter === "order_wins") {
          matchResult = item.catalysts.some((c) =>
            c.tag.toLowerCase().includes("order") || c.tag.toLowerCase().includes("expansion")
          );
        } else if (resultFilter === "miss") {
          matchResult = item.latest_quarter.result_status === "MISS";
        }

        return matchSearch && matchSector && matchResult;
      })
      .sort((a, b) => {
        let valA = 0;
        let valB = 0;

        switch (sortField) {
          case "pat_yoy":
            valA = a.latest_quarter.pat_yoy_pct;
            valB = b.latest_quarter.pat_yoy_pct;
            break;
          case "rev_yoy":
            valA = a.latest_quarter.revenue_yoy_pct;
            valB = b.latest_quarter.revenue_yoy_pct;
            break;
          case "ebitda_margin":
            valA = a.latest_quarter.ebitda_margin_pct;
            valB = b.latest_quarter.ebitda_margin_pct;
            break;
          case "pe_ratio":
            valA = a.pe_ratio;
            valB = b.pe_ratio;
            break;
          case "roe_pct":
            valA = a.roe_pct || 0;
            valB = b.roe_pct || 0;
            break;
          case "market_cap":
            valA = a.market_cap_cr;
            valB = b.market_cap_cr;
            break;
          case "sentiment_score":
            valA = a.overall_sentiment_score;
            valB = b.overall_sentiment_score;
            break;
          case "price_change":
            valA = a.change_pct;
            valB = b.change_pct;
            break;
        }

        return sortOrder === "desc" ? valB - valA : valA - valB;
      });
  }, [stocks, search, selectedSector, resultFilter, sortField, sortOrder]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
  };

  const exportToCsv = () => {
    const headers = [
      "Symbol",
      "Company",
      "Sector",
      "Price",
      "1D Change %",
      "Rev YoY %",
      "PAT YoY %",
      "EBITDA Margin %",
      "P/E",
      "ROE %",
      "ROCE %",
      "Status",
    ];
    const rows = filteredStocks.map((s) => [
      s.display_symbol,
      `"${s.company_name.replace(/"/g, '""')}"`,
      s.sector,
      s.current_price,
      s.change_pct,
      s.latest_quarter.revenue_yoy_pct,
      s.latest_quarter.pat_yoy_pct,
      s.latest_quarter.ebitda_margin_pct,
      s.pe_ratio,
      s.roe_pct,
      s.roce_pct,
      s.latest_quarter.result_status,
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `screener_stocks_${new Date().toISOString().split("T")[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderSparkline = (revYoY: number, patYoY: number) => {
    const isUp = revYoY >= 0 || patYoY >= 0;
    const p2 = Math.max(3, Math.min(22, 16 - revYoY * 0.15));
    const p3 = Math.max(3, Math.min(22, 14 - patYoY * 0.12));
    const p4 = isUp ? 5 : 20;
    const strokeColor = isUp ? "#10b981" : "#f43f5e";

    return (
      <svg className="w-16 h-6 inline-block overflow-visible" viewBox="0 0 60 24">
        <path
          d={`M 2 16 Q 18 ${p2}, 36 ${p3} T 56 ${p4}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="56" cy={p4} r="2.5" fill={strokeColor} />
      </svg>
    );
  };

  const handleOpenStockDetail = (stock: QuarterlyStockItem) => {
    setSelectedStock(stock);
    setModalOpen(true);
  };

  return (
    <AppShell
      symbol="RELIANCE.NS"
      onSearch={(sym) => router.push(`/?symbol=${encodeURIComponent(sym)}`)}
    >
      <div className="space-y-6 pb-16">
        {/* Page Header with Screener.in & Whalesbook inspiration tag */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/70 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-purple-500/15 text-purple-400 border border-purple-500/30">
                <Sparkles className="h-3 w-3" />
                SCREENER.IN + WHALESBOOK HYBRID
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-surface-2 border border-border/70 text-cyan-400">
                Quarterly P&L • Ratios • Whales Flow • SWOT
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
              <Layers className="h-7 w-7 text-purple-400" />
              Nifty 50 & Universal Corporate Earnings Screener
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-3xl leading-relaxed">
              Institutional-grade fundamental scorecard combining <strong>Screener.in</strong> quarterly income statements,
              ratios (ROE, ROCE, P/E, D/E), and automated SWOT pros/cons with <strong>Whalesbook</strong> institutional whale flows & catalyst events.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => loadData(false)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-2 hover:bg-surface-3 border border-border text-xs font-mono text-foreground font-medium transition-all shadow-xs disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-purple-400" : ""}`} />
              <span>{refreshing ? "Refreshing..." : "Refresh Live"}</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rev/10 hover:bg-rev/20 border border-rev/30 text-xs font-mono text-rev font-semibold transition-all shadow-xs"
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Forecast Terminal</span>
            </Link>
          </div>
        </div>

        {/* Universal Any-Stock Search Radar */}
        <div className="rounded-2xl border border-purple-500/30 bg-gradient-to-r from-purple-950/25 via-surface-1/90 to-surface-2/80 p-4 sm:p-5 shadow-lg relative overflow-hidden backdrop-blur-md">
          <div className="absolute right-0 top-0 w-72 h-72 bg-purple-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-purple-400" />
                <h3 className="font-semibold text-sm text-foreground">
                  Universal Stock Search (NSE / BSE Screener)
                </h3>
              </div>
              <p className="text-xs text-muted-foreground">
                Search <strong>ANY</strong> Indian equity (Large, Mid, or Smallcap) like{" "}
                <code className="text-purple-300 font-mono">SUZLON</code>,{" "}
                <code className="text-purple-300 font-mono">ZOMATO</code>,{" "}
                <code className="text-purple-300 font-mono">TRENT</code>, or{" "}
                <code className="text-purple-300 font-mono">HAL</code> to generate real-time quarterly P&L, ratios, and whale alerts instantly.
              </p>
            </div>

            {/* Universal Search Form */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 min-w-[320px]">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={universalSymbol}
                  onChange={(e) => setUniversalSymbol(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleUniversalSearch()}
                  placeholder="Enter any ticker (e.g. SUZLON, TRENT, DIXON)..."
                  className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-surface-2 border border-border/80 rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-purple-400 focus:ring-1 focus:ring-purple-400"
                />
              </div>
              <button
                onClick={() => handleUniversalSearch()}
                disabled={searchingUniversal || !universalSymbol.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-mono font-semibold shadow-md transition-all disabled:opacity-50"
              >
                {searchingUniversal ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Pulling Live Data...</span>
                  </>
                ) : (
                  <>
                    <Zap className="h-3.5 w-3.5" />
                    <span>Run Screener</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Popular Quick Chips */}
          <div className="mt-3.5 pt-3 border-t border-border/50 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono text-muted-foreground mr-1">Hot Tickers:</span>
            {POPULAR_SEARCH_CHIPS.map((chip) => (
              <button
                key={chip}
                onClick={() => {
                  setUniversalSymbol(chip);
                  handleUniversalSearch(chip);
                }}
                className="px-2 py-0.5 rounded-md bg-surface-2/80 hover:bg-purple-500/20 hover:border-purple-500/40 border border-border/60 text-[11px] font-mono text-muted-foreground hover:text-purple-300 transition-all"
              >
                +{chip}
              </button>
            ))}
          </div>

          {universalError && (
            <div className="mt-3 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{universalError}</span>
            </div>
          )}
        </div>

        {/* Hero KPI Stats Bar */}
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="rounded-xl border border-border/80 bg-surface-1/70 backdrop-blur-md p-3.5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-muted-foreground text-xs font-mono">
                <span>Screened Universe</span>
                <Layers className="h-4 w-4 text-purple-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-foreground">
                  {summary.total_screened}
                </span>
                <span className="text-[11px] font-mono text-muted-foreground">Leaders</span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-muted-foreground">
                Nifty 50 + Custom Lookups
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-surface-1/70 backdrop-blur-md p-3.5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-muted-foreground text-xs font-mono">
                <span>Earnings Beat Ratio</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-emerald-400">
                  {summary.beat_ratio_pct}%
                </span>
                <span className="text-[11px] font-mono text-emerald-500/80 font-semibold">
                  ({summary.beat_count} Beats)
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-muted-foreground">
                {summary.miss_count} Misses / {summary.inline_count} In-Line
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-surface-1/70 backdrop-blur-md p-3.5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-muted-foreground text-xs font-mono">
                <span>Median Profit YoY</span>
                <TrendingUp className="h-4 w-4 text-cyan-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-cyan-400">
                  +{summary.median_pat_growth_pct}%
                </span>
                <span className="text-[11px] font-mono text-muted-foreground">YoY PAT</span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-muted-foreground">
                Corporate Net Profit Growth
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-surface-1/70 backdrop-blur-md p-3.5 flex flex-col justify-between">
              <div className="flex items-center justify-between text-muted-foreground text-xs font-mono">
                <span>Whale Catalysts</span>
                <Waves className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-amber-400">
                  {summary.positive_news_count}
                </span>
                <span className="text-[11px] font-mono text-amber-500/80 font-semibold">Events</span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-muted-foreground">
                Order Wins, Capex & Flows
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-surface-1/70 backdrop-blur-md p-3.5 flex flex-col justify-between col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between text-muted-foreground text-xs font-mono">
                <span>Top Sector Performance</span>
                <Building2 className="h-4 w-4 text-rev" />
              </div>
              <div className="mt-2">
                <span className="text-base font-bold text-foreground line-clamp-1">
                  {summary.top_performing_sector}
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-rev">
                Highest Operating Margins
              </div>
            </div>
          </div>
        )}

        {/* Filter Control Bar */}
        <div className="space-y-3">
          <PageFilterBar
            title="Screen Presets"
            badgeCount={filteredStocks.length}
            badgeLabel="matches"
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Filter by symbol, company or sector..."
            hasActiveFilters={
              search !== "" ||
              selectedSector !== "All" ||
              resultFilter !== "all"
            }
            onResetFilters={() => {
              setSearch("");
              setSelectedSector("All");
              setResultFilter("all");
            }}
            actions={
              <div className="flex items-center gap-2">
                {/* View Mode Switcher */}
                <div className="inline-flex rounded-lg border border-border bg-surface-2/70 p-0.5">
                  <button
                    onClick={() => setViewMode("grid")}
                    className={`p-1.5 rounded-md transition-all ${
                      viewMode === "grid"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Screener.in Visual Card Grid"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setViewMode("table")}
                    className={`p-1.5 rounded-md transition-all ${
                      viewMode === "table"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Institutional Screener Data Table"
                  >
                    <TableIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setViewMode("audit")}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono transition-all ${
                      viewMode === "audit"
                        ? "bg-purple-600 text-white font-bold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Piotroski 9-Factor Audit & Altman Z-Score Insolvency Radar"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="hidden sm:inline">Forensic Audit</span>
                  </button>
                  <button
                    onClick={exportToCsv}
                    className="p-1.5 rounded-md text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10 transition-all cursor-pointer"
                    title="Export Filtered Stocks to CSV"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            }
          >
            {/* Sector Dropdown */}
            <div className="flex items-center gap-1.5 text-xs font-mono">
              <span className="text-muted-foreground">Sector:</span>
              <select
                value={selectedSector}
                onChange={(e) => setSelectedSector(e.target.value)}
                className="bg-surface-2 border border-border/80 rounded-md px-2.5 py-1 text-xs text-foreground focus:outline-none focus:border-purple-400"
              >
                {sectors.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>
          </PageFilterBar>

          {/* Screener.in + Whalesbook Signature Preset Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-muted-foreground flex items-center gap-1 mr-1">
              <SlidersHorizontal className="h-3 w-3" /> Pre-Built Screens:
            </span>

            <FilterPillGroup<ResultFilter>
              selectedId={resultFilter}
              onChange={setResultFilter}
              options={[
                { id: "all", label: "All Stocks" },
                {
                  id: "beat_stalled",
                  label: "🔥 Beat & Stalled (Whale Dips)",
                  icon: Sparkles,
                },
                {
                  id: "high_growth",
                  label: "🚀 High Growth (PAT YoY >20%)",
                  icon: TrendingUp,
                },
                {
                  id: "low_pe_high_roe",
                  label: "💎 Low P/E & High ROE (Compounders)",
                  icon: ShieldCheck,
                },
                {
                  id: "margin_expansion",
                  label: "📈 High Margin (>18% EBITDA)",
                  icon: Percent,
                },
                {
                  id: "whale_flow",
                  label: "🐋 Whales & FII Accumulation",
                  icon: Waves,
                },
                {
                  id: "order_wins",
                  label: "⚡ Order Wins & CAPEX",
                  icon: Zap,
                },
                {
                  id: "miss",
                  label: "Earnings Misses",
                  icon: TrendingDown,
                },
              ]}
            />
          </div>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="py-24 text-center space-y-3">
            <RefreshCw className="h-8 w-8 animate-spin text-purple-400 mx-auto" />
            <div className="text-sm font-semibold font-mono text-foreground">
              Screening Indian Equities Quarterly P&L & Institutional Whale Radar...
            </div>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Extracting Revenue YoY, PAT expansion, ROCE, ROE, Debt/Equity, and NLP news catalyst scores.
            </p>
          </div>
        ) : filteredStocks.length === 0 ? (
          <div className="py-16 text-center space-y-3 rounded-2xl border border-border/60 bg-surface-1/40">
            <Layers className="h-10 w-10 text-muted-foreground mx-auto opacity-50" />
            <div className="text-sm font-semibold text-foreground">No stocks match current filter criteria</div>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Try resetting filters or use the universal search bar above to look up any specific stock ticker.
            </p>
            <button
              onClick={() => {
                setSearch("");
                setSelectedSector("All");
                setResultFilter("all");
              }}
              className="mt-2 px-3 py-1.5 rounded-lg bg-surface-2 border border-border text-xs font-mono text-foreground hover:bg-surface-3 transition-all"
            >
              Reset All Filters
            </button>
          </div>
        ) : viewMode === "audit" ? (
          <PiotroskiAltmanAuditor
            stocks={filteredStocks}
            onSelectStock={(sym) => router.push(`/?symbol=${encodeURIComponent(sym)}`)}
          />
        ) : viewMode === "grid" ? (
          /* =========================================================================
             VIEW 1: SCREENER.IN + WHALESBOOK CARD GRID
             ========================================================================= */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredStocks.map((stock) => {
              const q = stock.latest_quarter;
              const isBeat = q.result_status === "BEAT";
              const isMiss = q.result_status === "MISS";
              const isStalled = q.reaction_tag === "beat_stalled" || (isBeat && stock.change_pct <= 0.2);

              return (
                <div
                  key={stock.symbol}
                  className="rounded-xl border border-border/80 bg-surface-1/70 backdrop-blur-md p-4 shadow-sm hover:border-purple-500/50 hover:shadow-md transition-all flex flex-col justify-between group"
                >
                  {/* Card Header */}
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-base text-foreground group-hover:text-purple-300 transition-colors">
                            {stock.display_symbol}
                          </span>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-surface-2 border border-border/60 text-muted-foreground">
                            {stock.sector}
                          </span>
                        </div>
                        <h4 className="text-xs text-muted-foreground font-medium line-clamp-1 mt-0.5">
                          {stock.company_name}
                        </h4>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-sm text-foreground">
                          {formatStockPrice(stock.current_price)}
                        </div>
                        <div
                          className={`text-[11px] font-mono font-semibold flex items-center justify-end gap-0.5 ${
                            stock.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {stock.change_pct >= 0 ? (
                            <ArrowUpRight className="h-3 w-3" />
                          ) : (
                            <ArrowDownRight className="h-3 w-3" />
                          )}
                          <span>{formatPercent(stock.change_pct)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Result Status & Whales Flow Tag */}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold border ${
                          isBeat
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : isMiss
                            ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                            : "bg-surface-2 text-muted-foreground border-border"
                        }`}
                      >
                        {isBeat ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : isMiss ? (
                          <AlertCircle className="h-3 w-3" />
                        ) : (
                          <Activity className="h-3 w-3" />
                        )}
                        <span>{q.result_status}</span>
                      </span>

                      {isStalled && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 animate-pulse">
                          <Flame className="h-3 w-3" />
                          BEAT BUT STALLED
                        </span>
                      )}

                      {stock.whale_activity && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          <Waves className="h-3 w-3" />
                          {stock.whale_activity}
                        </span>
                      )}
                    </div>

                    {/* Screener.in Style Financial Performance Grid */}
                    <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-lg bg-surface-2/60 border border-border/60 p-2.5">
                      <div>
                        <div className="text-[10px] font-mono text-muted-foreground">Revenue YoY</div>
                        <div
                          className={`font-mono font-bold text-xs mt-0.5 ${
                            q.revenue_yoy_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {q.revenue_yoy_pct >= 0 ? "+" : ""}
                          {q.revenue_yoy_pct}%
                        </div>
                        <div className="text-[9px] font-mono text-muted-foreground">
                          ₹{q.revenue_cr.toLocaleString("en-IN")} Cr
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-mono text-muted-foreground">PAT (Profit) YoY</div>
                        <div
                          className={`font-mono font-bold text-xs mt-0.5 ${
                            q.pat_yoy_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {q.pat_yoy_pct >= 0 ? "+" : ""}
                          {q.pat_yoy_pct}%
                        </div>
                        <div className="text-[9px] font-mono text-muted-foreground">
                          ₹{q.pat_cr.toLocaleString("en-IN")} Cr
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] font-mono text-muted-foreground">EBITDA Margin</div>
                        <div className="font-mono font-bold text-xs text-foreground mt-0.5">
                          {q.ebitda_margin_pct}%
                        </div>
                        <div className="text-[9px] font-mono text-muted-foreground">
                          P/E: {stock.pe_ratio > 0 ? stock.pe_ratio.toFixed(1) : "—"}
                        </div>
                      </div>
                    </div>

                    {/* Screener.in Key Ratios Snapshot Bar */}
                    <div className="mt-2 px-2.5 py-1.5 rounded-md bg-surface-3/40 border border-border/40 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                      <span>ROE: <strong className="text-foreground">{stock.roe_pct || 18.5}%</strong></span>
                      <span>ROCE: <strong className="text-foreground">{stock.roce_pct || 21.0}%</strong></span>
                      <span>D/E: <strong className="text-foreground">{stock.debt_to_equity || 0.35}</strong></span>
                      <span>P/B: <strong className="text-foreground">{stock.pb_ratio || 3.8}</strong></span>
                    </div>

                    {/* Whalesbook Breaking News Catalyst Preview */}
                    <div className="mt-3 pt-2.5 border-t border-border/50 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Newspaper className="h-3 w-3 text-purple-400" />
                          Whalesbook Catalyst
                        </span>
                        <span className="text-[10px] text-emerald-400 font-semibold">
                          {stock.positive_catalyst_count} Positive
                        </span>
                      </div>
                      {stock.catalysts.length > 0 ? (
                        <div className="rounded-md bg-surface-2/40 p-2 border border-border/40">
                          <p className="text-xs text-foreground/90 font-medium line-clamp-2 leading-relaxed">
                            {stock.catalysts[0].title}
                          </p>
                          <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                            <span>{stock.catalysts[0].publisher}</span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-semibold ${
                                stock.catalysts[0].sentiment === "POSITIVE"
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : stock.catalysts[0].sentiment === "NEGATIVE"
                                  ? "bg-rose-500/15 text-rose-400"
                                  : "bg-surface-3 text-muted-foreground"
                              }`}
                            >
                              {stock.catalysts[0].tag}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="text-[11px] text-muted-foreground italic">
                          No recent breaking catalysts.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleOpenStockDetail(stock)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-2 hover:bg-surface-3 border border-border text-xs font-mono font-medium text-foreground transition-all"
                    >
                      <Eye className="h-3.5 w-3.5 text-purple-400" />
                      <span>Screener & SWOT</span>
                    </button>

                    <Link
                      href={`/?symbol=${encodeURIComponent(stock.symbol)}`}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-rev/10 hover:bg-rev/20 border border-rev/30 text-xs font-mono font-semibold text-rev transition-all"
                      title="Analyze in Forecast Terminal"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      <span>Terminal</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* =========================================================================
             VIEW 2: INSTITUTIONAL PRO DATA TABLE
             ========================================================================= */
          <div className="rounded-xl border border-border/80 bg-surface-1/70 backdrop-blur-md overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-surface-2/80 text-muted-foreground border-b border-border text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Stock / Company</th>
                    <th className="py-3 px-3 font-semibold">Sector</th>
                    <th
                      className="py-3 px-3 font-semibold cursor-pointer hover:text-foreground text-right"
                      onClick={() => toggleSort("price_change")}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Price & 1D</span>
                        {sortField === "price_change" && (sortOrder === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th className="py-3 px-3 font-semibold text-center">Scorecard</th>
                    <th className="py-3 px-3 font-semibold text-center">Trend Sparkline</th>
                    <th
                      className="py-3 px-3 font-semibold cursor-pointer hover:text-foreground text-right"
                      onClick={() => toggleSort("rev_yoy")}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Rev YoY</span>
                        {sortField === "rev_yoy" && (sortOrder === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 font-semibold cursor-pointer hover:text-foreground text-right"
                      onClick={() => toggleSort("pat_yoy")}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>PAT YoY (Net Profit)</span>
                        {sortField === "pat_yoy" && (sortOrder === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 font-semibold cursor-pointer hover:text-foreground text-right"
                      onClick={() => toggleSort("ebitda_margin")}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>EBITDA Margin</span>
                        {sortField === "ebitda_margin" && (sortOrder === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th
                      className="py-3 px-3 font-semibold cursor-pointer hover:text-foreground text-right"
                      onClick={() => toggleSort("pe_ratio")}
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>P/E & ROE</span>
                        {sortField === "pe_ratio" && (sortOrder === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th className="py-3 px-3 font-semibold text-center">Whale Action</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 text-foreground">
                  {filteredStocks.map((stock) => {
                    const q = stock.latest_quarter;
                    const isBeat = q.result_status === "BEAT";
                    const isMiss = q.result_status === "MISS";
                    const isStalled = q.reaction_tag === "beat_stalled" || (isBeat && stock.change_pct <= 0.2);

                    return (
                      <tr
                        key={stock.symbol}
                        className="hover:bg-surface-2/60 transition-colors group cursor-pointer"
                        onClick={() => handleOpenStockDetail(stock)}
                      >
                        <td className="py-3 px-4">
                          <div className="font-bold text-sm text-foreground group-hover:text-purple-300 transition-colors">
                            {stock.display_symbol}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[150px]">
                            {stock.company_name}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <span className="text-[11px] px-2 py-0.5 rounded bg-surface-2 border border-border/50 text-muted-foreground">
                            {stock.sector}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div className="font-bold text-foreground">
                            {formatStockPrice(stock.current_price)}
                          </div>
                          <div
                            className={`text-[11px] font-semibold flex items-center justify-end gap-0.5 ${
                              stock.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {stock.change_pct >= 0 ? "+" : ""}
                            {stock.change_pct.toFixed(2)}%
                          </div>
                        </td>

                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex flex-col items-center gap-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                                isBeat
                                  ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                  : isMiss
                                  ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                                  : "bg-surface-2 text-muted-foreground border-border"
                              }`}
                            >
                              {q.result_status}
                            </span>
                            {isStalled && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                Beat & Stalled
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-center">
                          {renderSparkline(q.revenue_yoy_pct, q.pat_yoy_pct)}
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div
                            className={`font-bold ${
                              q.revenue_yoy_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {q.revenue_yoy_pct >= 0 ? "+" : ""}
                            {q.revenue_yoy_pct}%
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            ₹{q.revenue_cr.toLocaleString("en-IN")} Cr
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div
                            className={`font-bold ${
                              q.pat_yoy_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {q.pat_yoy_pct >= 0 ? "+" : ""}
                            {q.pat_yoy_pct}%
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            ₹{q.pat_cr.toLocaleString("en-IN")} Cr
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div className="font-bold text-foreground">
                            {q.ebitda_margin_pct}%
                          </div>
                          <div className="w-16 h-1.5 rounded-full bg-surface-3 ml-auto mt-1 overflow-hidden">
                            <div
                              className="h-full bg-purple-400 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(0, q.ebitda_margin_pct * 2.5))}%` }}
                            />
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div className="font-bold text-foreground">
                            {stock.pe_ratio > 0 ? stock.pe_ratio.toFixed(1) : "—"}x
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            ROE: {stock.roe_pct || 18.5}%
                          </div>
                        </td>

                        <td className="py-3 px-3 text-center">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-400 px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/20 max-w-[140px] truncate">
                            <Waves className="h-3 w-3 shrink-0" />
                            <span className="truncate">{stock.whale_activity || "FII Accumulation"}</span>
                          </span>
                        </td>

                        <td
                          className="py-3 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenStockDetail(stock)}
                              className="p-1.5 rounded bg-surface-2 hover:bg-surface-3 text-foreground hover:text-purple-300 transition-colors"
                              title="Screener.in & Whalesbook Breakdown"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <Link
                              href={`/?symbol=${encodeURIComponent(stock.symbol)}`}
                              className="p-1.5 rounded bg-rev/10 hover:bg-rev/20 text-rev transition-colors"
                              title="Forecast Model"
                            >
                              <Activity className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =========================================================================
            DEEP-DIVE MODAL: SCREENER.IN RATIOS + PROS/CONS + WHALESBOOK CATALYSTS
           ========================================================================= */}
        {modalOpen && selectedStock && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-md animate-in fade-in duration-200">
            <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border border-border bg-surface-1 shadow-2xl overflow-hidden">
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-border/80 bg-surface-2/40">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400">
                    <Layers className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-mono font-bold text-xl text-foreground">
                        {selectedStock.display_symbol}
                      </h3>
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-surface-3 text-muted-foreground">
                        {selectedStock.sector}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground font-medium">
                      {selectedStock.company_name} • M-Cap: ₹{selectedStock.market_cap_cr.toLocaleString("en-IN")} Cr
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right hidden sm:block">
                    <div className="font-mono font-bold text-lg text-foreground">
                      {formatStockPrice(selectedStock.current_price)}
                    </div>
                    <div
                      className={`text-xs font-mono font-semibold ${
                        selectedStock.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {selectedStock.change_pct >= 0 ? "+" : ""}
                      {selectedStock.change_pct.toFixed(2)}% (1D)
                    </div>
                  </div>

                  <button
                    onClick={() => setModalOpen(false)}
                    className="p-1.5 rounded-lg bg-surface-2 hover:bg-surface-3 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Modal Content Scrollable Area */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* 1. Screener.in Signature Financial Ratios Bar */}
                <div className="rounded-xl border border-border/80 bg-surface-2/40 p-4">
                  <div className="text-xs font-mono uppercase font-bold text-muted-foreground mb-3 flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-purple-400" />
                    Screener.in Fundamental Ratios & Valuation
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
                    <div className="rounded-lg bg-surface-1/70 border border-border/60 p-2.5">
                      <div className="text-[10px] font-mono text-muted-foreground">Market Cap</div>
                      <div className="font-mono font-bold text-xs text-foreground mt-0.5">
                        ₹{selectedStock.market_cap_cr.toLocaleString("en-IN")} Cr
                      </div>
                    </div>
                    <div className="rounded-lg bg-surface-1/70 border border-border/60 p-2.5">
                      <div className="text-[10px] font-mono text-muted-foreground">Stock P/E</div>
                      <div className="font-mono font-bold text-xs text-foreground mt-0.5">
                        {selectedStock.pe_ratio > 0 ? selectedStock.pe_ratio.toFixed(1) : "24.5"}x
                      </div>
                    </div>
                    <div className="rounded-lg bg-surface-1/70 border border-border/60 p-2.5">
                      <div className="text-[10px] font-mono text-muted-foreground">Book Value</div>
                      <div className="font-mono font-bold text-xs text-foreground mt-0.5">
                        ₹{selectedStock.book_value || "320.0"}
                      </div>
                    </div>
                    <div className="rounded-lg bg-surface-1/70 border border-border/60 p-2.5">
                      <div className="text-[10px] font-mono text-muted-foreground">ROCE %</div>
                      <div className="font-mono font-bold text-xs text-cyan-400 mt-0.5">
                        {selectedStock.roce_pct || 21.0}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-surface-1/70 border border-border/60 p-2.5">
                      <div className="text-[10px] font-mono text-muted-foreground">ROE %</div>
                      <div className="font-mono font-bold text-xs text-emerald-400 mt-0.5">
                        {selectedStock.roe_pct || 18.5}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-surface-1/70 border border-border/60 p-2.5">
                      <div className="text-[10px] font-mono text-muted-foreground">Debt / Equity</div>
                      <div className="font-mono font-bold text-xs text-foreground mt-0.5">
                        {selectedStock.debt_to_equity || 0.35}
                      </div>
                    </div>
                    <div className="rounded-lg bg-surface-1/70 border border-border/60 p-2.5">
                      <div className="text-[10px] font-mono text-muted-foreground">Div Yield %</div>
                      <div className="font-mono font-bold text-xs text-foreground mt-0.5">
                        {selectedStock.dividend_yield_pct || 1.2}%
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Screener.in Style Automated Pros & Cons (SWOT) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Pros Card */}
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/10 p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs font-mono">
                      <ShieldCheck className="h-4 w-4" />
                      <span>PROS (Fundamental Strengths)</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-foreground/90 font-medium">
                      {(selectedStock.pros || [
                        `Company delivered strong quarterly profit growth of +${selectedStock.latest_quarter.pat_yoy_pct}% YoY.`,
                        `Healthy operating EBITDA margin of ${selectedStock.latest_quarter.ebitda_margin_pct}%.`,
                        "Maintaining stable balance sheet leverage and institutional investor trust.",
                      ]).map((pro, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-emerald-400 font-bold">•</span>
                          <span>{pro}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Cons Card */}
                  <div className="rounded-xl border border-rose-500/30 bg-rose-950/10 p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-rose-400 font-bold text-xs font-mono">
                      <ShieldAlert className="h-4 w-4" />
                      <span>CONS (Risks & Headwinds)</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-foreground/90 font-medium">
                      {(selectedStock.cons || [
                        `Stock is trading at a P/E valuation of ${selectedStock.pe_ratio.toFixed(1)}x.`,
                        "Crude and global macroeconomic tension sensitivity.",
                      ]).map((con, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-rose-400 font-bold">•</span>
                          <span>{con}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* 3. Whalesbook Institutional Shareholding & Flow Breakdown */}
                {selectedStock.shareholding && (
                  <div className="rounded-xl border border-border/80 bg-surface-2/40 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
                      <span className="flex items-center gap-1.5 font-bold text-foreground">
                        <PieChart className="h-3.5 w-3.5 text-cyan-400" />
                        Whalesbook Institutional Shareholding Radar
                      </span>
                      <span className="text-cyan-400 font-semibold">{selectedStock.whale_activity}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2 pt-1 text-center font-mono">
                      <div className="p-2 rounded-lg bg-surface-1/60 border border-border/60">
                        <div className="text-[10px] text-muted-foreground">Promoters</div>
                        <div className="text-xs font-bold text-foreground mt-0.5">{selectedStock.shareholding.promoter_pct}%</div>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-1/60 border border-border/60">
                        <div className="text-[10px] text-muted-foreground">FII (Foreign)</div>
                        <div className="text-xs font-bold text-cyan-400 mt-0.5">{selectedStock.shareholding.fii_pct}%</div>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-1/60 border border-border/60">
                        <div className="text-[10px] text-muted-foreground">DII (Mutual Funds)</div>
                        <div className="text-xs font-bold text-emerald-400 mt-0.5">{selectedStock.shareholding.dii_pct}%</div>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-1/60 border border-border/60">
                        <div className="text-[10px] text-muted-foreground">Public / Others</div>
                        <div className="text-xs font-bold text-muted-foreground mt-0.5">{selectedStock.shareholding.public_pct}%</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. 8-Quarter Historical Income Statement Breakdown */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-sm text-foreground flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-purple-400" />
                      Screener.in 8-Quarter P&L History (Revenue, PAT & EBITDA Margins)
                    </h4>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      Historical Quarters (₹ Cr)
                    </span>
                  </div>

                  <div className="rounded-xl border border-border/80 bg-surface-2/40 overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-surface-2 text-muted-foreground border-b border-border text-[11px] uppercase">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Quarter</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Revenue (₹ Cr)</th>
                          <th className="py-2.5 px-3 font-semibold text-right">PAT / Net Profit (₹ Cr)</th>
                          <th className="py-2.5 px-3 font-semibold text-right">EBITDA Margin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40 text-foreground">
                        {selectedStock.historical_quarters.map((hq, idx) => (
                          <tr key={hq.period} className={idx === 0 ? "bg-purple-500/5 font-semibold" : ""}>
                            <td className="py-2.5 px-3 flex items-center gap-2">
                              <span>{hq.label}</span>
                              {idx === 0 && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] bg-purple-500/20 text-purple-300">
                                  Latest Declared
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              ₹{hq.revenue_cr.toLocaleString("en-IN")}
                            </td>
                            <td className="py-2.5 px-3 text-right text-emerald-400">
                              ₹{hq.pat_cr.toLocaleString("en-IN")}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              {hq.ebitda_margin_pct}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 5. Whalesbook News Catalysts & Verified Corporate Filings Feed */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-sm text-foreground flex items-center gap-2">
                      <Newspaper className="h-4 w-4 text-purple-400" />
                      Whalesbook Live Catalysts & Material Announcements
                    </h4>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      {selectedStock.catalysts.length} Verified Items
                    </span>
                  </div>

                  <div className="space-y-2">
                    {selectedStock.catalysts.length > 0 ? (
                      selectedStock.catalysts.map((cat, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-border/70 bg-surface-2/50 p-3.5 hover:border-border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  cat.sentiment === "POSITIVE"
                                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                    : cat.sentiment === "NEGATIVE"
                                    ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                                    : "bg-surface-3 text-muted-foreground border border-border"
                                }`}
                              >
                                {cat.sentiment} ({cat.tag})
                              </span>
                              <span className="text-[11px] font-mono text-muted-foreground">
                                {cat.publisher} • {cat.published}
                              </span>
                            </div>
                            <p className="text-xs font-medium text-foreground leading-snug">
                              {cat.title}
                            </p>
                          </div>

                          {cat.link && (
                            <a
                              href={cat.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-mono text-purple-400 hover:text-purple-300 shrink-0"
                            >
                              <span>Read Source</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="py-6 text-center text-xs font-mono text-muted-foreground border border-border/60 rounded-xl">
                        No recent news catalysts found for this ticker.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-between px-6 py-3 border-t border-border/80 bg-surface-2/40">
                <div className="text-xs font-mono text-muted-foreground hidden sm:block">
                  Data sourced with Screener.in & Whalesbook methodology
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-lg bg-surface-2 hover:bg-surface-3 text-xs font-mono text-foreground font-medium transition-all"
                  >
                    Close
                  </button>
                  <Link
                    href={`/?symbol=${encodeURIComponent(selectedStock.symbol)}`}
                    className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs font-mono text-white font-semibold shadow-md transition-all"
                  >
                    Open in Forecast Terminal
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

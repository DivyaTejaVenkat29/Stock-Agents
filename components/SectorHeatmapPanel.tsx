"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart2,
  Building2,
  Calendar,
  CandlestickChart,
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  Globe2,
  Layers,
  LineChart as LineChartIcon,
  PieChart,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import NiftyStockChartModal from "@/components/NiftyStockChartModal";
import { fetchLiveMarketGrid, fetchSectorHeatmap, fetchSectorTimeseries, fetchStockChart } from "@/lib/api";
import { searchStockDirectory, STOCK_DIRECTORY, type StockDirectoryItem } from "@/lib/stockDirectory";
import { formatNumber, formatPercent, formatStockPrice } from "@/lib/format";
import type {
  LiveGridStockItem,
  LiveMarketGridResponse,
  SectorHeatmapGroup,
  SectorHeatmapResponse,
  SectorHeatmapStockItem,
  SectorTimeseriesItem,
  SectorTimeseriesResponse,
} from "@/lib/types";

interface SectorHeatmapPanelProps {
  onSelectStock?: (symbol: string) => void;
}

export default function SectorHeatmapPanel({ onSelectStock }: SectorHeatmapPanelProps) {
  const router = useRouter();
  const [data, setData] = useState<SectorHeatmapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<"1d" | "5d" | "1mo">("1d");
  const [metricMode, setMetricMode] = useState<"standardized" | "percent" | "normalized">("standardized");
  const [selectedSector, setSelectedSector] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [viewMode, setViewMode] = useState<"heatmap" | "standardized_chart" | "live_grid" | "rankings" | "table">("heatmap");

  // Standardized Multi-Stock Comparison Chart State (from plot_stocks)
  const [tsData, setTsData] = useState<SectorTimeseriesResponse | null>(null);
  const [tsLoading, setTsLoading] = useState(false);
  const [activeChartSector, setActiveChartSector] = useState<string>("Banking & Financials");
  const [selectedTraces, setSelectedTraces] = useState<Record<string, boolean>>({});

  // Real-Time Live Market Grid State (from dash_apps.py)
  const [liveGridData, setLiveGridData] = useState<LiveMarketGridResponse | null>(null);
  const [liveGridLoading, setLiveGridLoading] = useState(false);
  const [activeGridSector, setActiveGridSector] = useState<string>("Banking & Financials");
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Single Stock Modal
  const [selectedChartStock, setSelectedChartStock] = useState<SectorHeatmapStockItem | null>(null);
  const [chartModalOpen, setChartModalOpen] = useState(false);

  // Custom Stock Management (Add & Remove Stocks)
  const [customRemoved, setCustomRemoved] = useState<string[]>([]);
  const [customAdded, setCustomAdded] = useState<SectorHeatmapStockItem[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addSearchQuery, setAddSearchQuery] = useState("");
  const [selectedAddSector, setSelectedAddSector] = useState("Banking & Financials");
  const [selectedDirectoryItem, setSelectedDirectoryItem] = useState<StockDirectoryItem | null>(null);
  const [isAddingStock, setIsAddingStock] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Load custom stocks and removals from localStorage
  useEffect(() => {
    try {
      const savedRemoved = localStorage.getItem("qf_sector_removed_stocks");
      if (savedRemoved) setCustomRemoved(JSON.parse(savedRemoved));
      const savedAdded = localStorage.getItem("qf_sector_added_stocks");
      if (savedAdded) setCustomAdded(JSON.parse(savedAdded));
    } catch {
      // Ignore
    }
  }, []);

  const saveCustomRemoved = (newList: string[]) => {
    setCustomRemoved(newList);
    try {
      localStorage.setItem("qf_sector_removed_stocks", JSON.stringify(newList));
    } catch {
      // Ignore
    }
  };

  const saveCustomAdded = (newList: SectorHeatmapStockItem[]) => {
    setCustomAdded(newList);
    try {
      localStorage.setItem("qf_sector_added_stocks", JSON.stringify(newList));
    } catch {
      // Ignore
    }
  };

  const handleRemoveStock = (e: React.MouseEvent, symbol: string) => {
    e.stopPropagation();
    // If it was custom added, remove from customAdded
    if (customAdded.some((s) => s.symbol === symbol)) {
      const nextAdded = customAdded.filter((s) => s.symbol !== symbol);
      saveCustomAdded(nextAdded);
    } else {
      // Add to customRemoved
      const nextRemoved = Array.from(new Set([...customRemoved, symbol]));
      saveCustomRemoved(nextRemoved);
    }
  };

  const handleResetStocks = () => {
    setCustomRemoved([]);
    setCustomAdded([]);
    try {
      localStorage.removeItem("qf_sector_removed_stocks");
      localStorage.removeItem("qf_sector_added_stocks");
    } catch {
      // Ignore
    }
  };

  const handleConfirmAddStock = async () => {
    const rawSym = selectedDirectoryItem?.symbol || addSearchQuery.trim().toUpperCase();
    if (!rawSym) {
      setAddError("Please select or enter a valid stock symbol");
      return;
    }
    const cleanSym = rawSym.includes(".") ? rawSym : `${rawSym}.NS`;

    setIsAddingStock(true);
    setAddError(null);

    try {
      // Fetch live price & metrics for the newly added stock
      const chartRes = await fetchStockChart(cleanSym, "1d", "5m");
      const newItem: SectorHeatmapStockItem = {
        symbol: cleanSym,
        shortSymbol: cleanSym.replace(".NS", "").replace(".BO", ""),
        name: selectedDirectoryItem?.name || chartRes.shortName || cleanSym,
        sector: selectedAddSector,
        price: chartRes.currentPrice || 100,
        change: chartRes.change || 0,
        changePercent: chartRes.changePercent || 0,
        dayHigh: chartRes.high || chartRes.currentPrice,
        dayLow: chartRes.low || chartRes.currentPrice,
        volume: chartRes.points.reduce((acc, p) => acc + p.volume, 0) || 100000,
        currency: chartRes.currency || "INR",
      };

      // Un-remove if it was previously removed
      if (customRemoved.includes(cleanSym)) {
        saveCustomRemoved(customRemoved.filter((s) => s !== cleanSym));
      }

      // Add to custom added stocks
      const nextAdded = [...customAdded.filter((s) => s.symbol !== cleanSym), newItem];
      saveCustomAdded(nextAdded);

      setIsAddModalOpen(false);
      setAddSearchQuery("");
      setSelectedDirectoryItem(null);
    } catch (err: any) {
      // Fallback: add with estimated values if chart endpoint timed out
      const fallbackItem: SectorHeatmapStockItem = {
        symbol: cleanSym,
        shortSymbol: cleanSym.replace(".NS", "").replace(".BO", ""),
        name: selectedDirectoryItem?.name || cleanSym,
        sector: selectedAddSector,
        price: 100,
        change: 0,
        changePercent: 0,
        dayHigh: 100,
        dayLow: 100,
        volume: 50000,
        currency: "INR",
      };
      const nextAdded = [...customAdded.filter((s) => s.symbol !== cleanSym), fallbackItem];
      saveCustomAdded(nextAdded);
      setIsAddModalOpen(false);
      setAddSearchQuery("");
      setSelectedDirectoryItem(null);
    } finally {
      setIsAddingStock(false);
    }
  };

  // 1. Fetch Heatmap
  const loadHeatmap = (p: string) => {
    setLoading(true);
    setError(null);
    fetchSectorHeatmap(p)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message || "Failed to load sector heatmap data");
        setLoading(false);
      });
  };

  // 2. Fetch Standardized Timeseries (plot_stocks)
  const loadTimeseries = (sec: string, p: string) => {
    setTsLoading(true);
    fetchSectorTimeseries(sec, p)
      .then((res) => {
        setTsData(res);
        const initial: Record<string, boolean> = {};
        res.series.forEach((s) => {
          initial[s.symbol] = true;
        });
        setSelectedTraces(initial);
        setTsLoading(false);
      })
      .catch(() => setTsLoading(false));
  };

  // 3. Fetch Live Market Grid (dash_apps.py)
  const loadLiveGrid = (sec: string) => {
    setLiveGridLoading(true);
    fetchLiveMarketGrid(sec)
      .then((res) => {
        setLiveGridData(res);
        setLiveGridLoading(false);
      })
      .catch(() => setLiveGridLoading(false));
  };

  useEffect(() => {
    loadHeatmap(period);
  }, [period]);

  useEffect(() => {
    if (viewMode === "standardized_chart") {
      loadTimeseries(activeChartSector, period);
    } else if (viewMode === "live_grid") {
      loadLiveGrid(activeGridSector);
    }
  }, [viewMode, activeChartSector, activeGridSector, period]);

  // Auto-refresh interval for Live Market Grid (dash_apps.py interval component)
  useEffect(() => {
    if (viewMode !== "live_grid" || !autoRefresh) return;
    const timer = setInterval(() => {
      loadLiveGrid(activeGridSector);
    }, 45000); // 45 seconds polling
    return () => clearInterval(timer);
  }, [viewMode, autoRefresh, activeGridSector]);

  const handleStockClick = (symbol: string) => {
    if (onSelectStock) {
      onSelectStock(symbol);
    } else {
      router.push(`/?symbol=${encodeURIComponent(symbol)}`);
    }
  };

  const handleOpenChart = (e: React.MouseEvent, item: SectorHeatmapStockItem) => {
    e.stopPropagation();
    setSelectedChartStock(item);
    setChartModalOpen(true);
  };

  // Merged Data: applies customAdded and filters out customRemoved
  const mergedSectors = useMemo(() => {
    if (!data?.sectors) return [];

    const removedSet = new Set(customRemoved);
    const addedBySector: Record<string, SectorHeatmapStockItem[]> = {};
    customAdded.forEach((item) => {
      if (!removedSet.has(item.symbol)) {
        if (!addedBySector[item.sector]) addedBySector[item.sector] = [];
        addedBySector[item.sector].push(item);
      }
    });

    const sectors = data.sectors.map((sec) => {
      const existingStocks = sec.stocks.filter((s) => !removedSet.has(s.symbol));
      const extraStocks = (addedBySector[sec.sector] || []).filter(
        (extra) => !existingStocks.some((e) => e.symbol === extra.symbol)
      );
      const allSectorStocks = [...existingStocks, ...extraStocks];
      const changes = allSectorStocks.map((s) => s.changePercent);
      const standardizedScores = allSectorStocks.map((s) => s.standardizedPrice ?? 0);
      const avgChange = changes.length > 0 ? changes.reduce((a, b) => a + b, 0) / changes.length : 0;
      const avgStd = standardizedScores.length > 0 ? standardizedScores.reduce((a, b) => a + b, 0) / standardizedScores.length : 0;
      const gainers = allSectorStocks.filter((s) => (s.standardizedPrice ?? s.changePercent) >= 0).length;
      const losers = allSectorStocks.filter((s) => (s.standardizedPrice ?? s.changePercent) < 0).length;

      return {
        ...sec,
        stocks: allSectorStocks,
        stocksCount: allSectorStocks.length,
        avgChangePercent: Number(avgChange.toFixed(2)),
        avgStandardizedPrice: Number(avgStd.toFixed(2)),
        gainersCount: gainers,
        losersCount: losers,
      };
    });

    return sectors;
  }, [data?.sectors, customRemoved, customAdded]);

  // Filtered Sectors
  const filteredSectors = useMemo(() => {
    if (!mergedSectors.length) return [];
    if (selectedSector === "All") {
      if (!searchQuery.trim()) return mergedSectors;
      return mergedSectors
        .map((sec) => ({
          ...sec,
          stocks: sec.stocks.filter(
            (s) =>
              s.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
              s.name.toLowerCase().includes(searchQuery.toLowerCase())
          ),
        }))
        .filter((sec) => sec.stocks.length > 0);
    }
    const target = mergedSectors.find((s) => s.sector === selectedSector);
    if (!target) return [];
    if (!searchQuery.trim()) return [target];
    const filteredStocks = target.stocks.filter(
      (s) =>
        s.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
    return [{ ...target, stocks: filteredStocks }];
  }, [mergedSectors, selectedSector, searchQuery]);

  // Formatted chart points for Standardized Timeseries (plot_stocks)
  const timeseriesChartData = useMemo(() => {
    if (!tsData || !tsData.timestamps.length) return [];
    return tsData.timestamps.map((time, idx) => {
      const row: Record<string, any> = { time };
      tsData.series.forEach((s) => {
        if (selectedTraces[s.symbol]) {
          row[s.symbol] = s.data[idx] ?? 0;
        }
      });
      return row;
    });
  }, [tsData, selectedTraces]);

  const getHeatmapColor = (st: SectorHeatmapStockItem) => {
    if (metricMode === "standardized") {
      const z = st.standardizedPrice ?? 0;
      if (z >= 1.5) return "bg-emerald-600 border-emerald-500 text-white shadow-sm";
      if (z >= 0.5) return "bg-emerald-700/90 border-emerald-600/80 text-emerald-100";
      if (z > 0.0) return "bg-emerald-950/70 border-emerald-600/40 text-emerald-300";
      if (z === 0.0) return "bg-surface-2 border-line text-muted";
      if (z > -0.5) return "bg-rose-950/70 border-rose-600/40 text-rose-300";
      if (z > -1.5) return "bg-rose-700/90 border-rose-600/80 text-rose-100";
      return "bg-rose-600 border-rose-500 text-white shadow-sm";
    } else if (metricMode === "normalized") {
      const n = (st.normalizedPrice ?? 100) - 100;
      if (n >= 3.0) return "bg-emerald-600 border-emerald-500 text-white shadow-sm";
      if (n >= 1.0) return "bg-emerald-700/90 border-emerald-600/80 text-emerald-100";
      if (n > 0.0) return "bg-emerald-950/70 border-emerald-600/40 text-emerald-300";
      if (n === 0.0) return "bg-surface-2 border-line text-muted";
      if (n > -1.0) return "bg-rose-950/70 border-rose-600/40 text-rose-300";
      if (n > -3.0) return "bg-rose-700/90 border-rose-600/80 text-rose-100";
      return "bg-rose-600 border-rose-500 text-white shadow-sm";
    } else {
      const pct = st.changePercent;
      if (pct >= 3.0) return "bg-emerald-600 border-emerald-500 text-white shadow-sm";
      if (pct >= 1.5) return "bg-emerald-700/90 border-emerald-600/80 text-emerald-100";
      if (pct > 0.0) return "bg-emerald-950/70 border-emerald-600/40 text-emerald-300";
      if (pct === 0.0) return "bg-surface-2 border-line text-muted";
      if (pct > -1.5) return "bg-rose-950/70 border-rose-600/40 text-rose-300";
      if (pct > -3.0) return "bg-rose-700/90 border-rose-600/80 text-rose-100";
      return "bg-rose-600 border-rose-500 text-white shadow-sm";
    }
  };

  return (
    <section aria-label="Sector Heatmap and Live Tracker" className="rounded-xl border border-line bg-surface-1 p-3.5 sm:p-5 space-y-5">
      {/* Top Header Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-rev" />
            <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
              NSE Sector Heatmap & Standardized Tracker
            </h2>
            <span className="rounded bg-rev/15 px-2 py-0.5 text-[10px] font-bold text-rev border border-rev/30 uppercase tracking-wide">
              {metricMode === "standardized" ? "Standardized Z-Score Price Mode" : metricMode === "normalized" ? "Base 100 Normalized Mode" : "% Return Mode"}
            </span>
          </div>
          <p className="text-xs text-muted mt-1 flex flex-wrap items-center gap-2">
            <span>
              Standardized relative prices (from Django StockAnalyzer), sector breadth, and live stream
            </span>
            <span className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-accent border border-line">
              Active Timeframe: {period === "1d" ? "1-Day Session" : period === "5d" ? "5-Day Window" : "1-Month Window"}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Metric Mode Toggle (Standardized Price vs % Return vs Base 100) */}
          <div className="flex rounded-md border border-line bg-surface-2/80 p-0.5 text-xs font-mono">
            <button
              type="button"
              onClick={() => setMetricMode("standardized")}
              className={`px-2.5 py-1 rounded font-bold transition-all ${
                metricMode === "standardized"
                  ? "bg-rev text-background shadow-xs font-extrabold"
                  : "text-muted hover:text-foreground font-semibold"
              }`}
              title="Standardized Price (Z-Score σ): (Price - Mean) / Std Dev"
            >
              Standardized Price (σ)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode("percent")}
              className={`px-2.5 py-1 rounded font-bold transition-all ${
                metricMode === "percent"
                  ? "bg-rev text-background shadow-xs font-extrabold"
                  : "text-muted hover:text-foreground font-semibold"
              }`}
              title="Period Return Percentage"
            >
              Return (%)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode("normalized")}
              className={`px-2.5 py-1 rounded font-bold transition-all ${
                metricMode === "normalized"
                  ? "bg-rev text-background shadow-xs font-extrabold"
                  : "text-muted hover:text-foreground font-semibold"
              }`}
              title="Normalized Baseline Index = 100"
            >
              Base 100
            </button>
          </div>

          {/* Period Toggles with clean high-contrast active styling */}
          <div className="flex rounded-md border border-line bg-surface-2/80 p-0.5 text-xs font-mono">
            {(["1d", "5d", "1mo"] as const).map((p) => {
              const isActive = period === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-1 rounded font-bold uppercase transition-all flex items-center gap-1 ${
                    isActive
                      ? "bg-rev text-background shadow-xs font-extrabold"
                      : "text-muted hover:text-foreground hover:bg-surface-1/50 font-semibold"
                  }`}
                >
                  <span>{p}</span>
                  {isActive && loading && <RefreshCw className="h-3 w-3 animate-spin text-background" />}
                </button>
              );
            })}
          </div>

          {/* View Mode Navigation Tabs */}
          <div className="flex rounded-md border border-line bg-surface-2 p-0.5 text-xs overflow-x-auto terminal-scroll">
            <button
              type="button"
              onClick={() => setViewMode("heatmap")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-all shrink-0 ${
                viewMode === "heatmap" ? "bg-surface-1 text-foreground shadow-xs" : "text-muted hover:text-foreground"
              }`}
            >
              <Flame className="h-3.5 w-3.5 text-rev" />
              <span>Treemap Heatmap</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("standardized_chart")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-all shrink-0 ${
                viewMode === "standardized_chart" ? "bg-surface-1 text-foreground shadow-xs" : "text-muted hover:text-foreground"
              }`}
              title="Standardized stock overlay chart (from plot_stocks)"
            >
              <LineChartIcon className="h-3.5 w-3.5 text-accent" />
              <span>Sector Comparison (Chart)</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("live_grid")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded font-semibold transition-all shrink-0 ${
                viewMode === "live_grid" ? "bg-surface-1 text-foreground shadow-xs" : "text-muted hover:text-foreground"
              }`}
              title="Live Real-time candle stream (from dash_apps.py)"
            >
              <Radio className="h-3.5 w-3.5 text-up animate-pulse" />
              <span>Real-Time Stream</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("rankings")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-all shrink-0 ${
                viewMode === "rankings" ? "bg-surface-1 text-foreground shadow-xs" : "text-muted hover:text-foreground"
              }`}
            >
              <BarChart2 className="h-3.5 w-3.5" />
              <span>Rankings</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-all shrink-0 ${
                viewMode === "table" ? "bg-surface-1 text-foreground shadow-xs" : "text-muted hover:text-foreground"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Table</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              loadHeatmap(period);
              if (viewMode === "standardized_chart") loadTimeseries(activeChartSector, period);
              if (viewMode === "live_grid") loadLiveGrid(activeGridSector);
            }}
            className="rounded-md border border-line bg-surface-2 p-1.5 text-muted hover:text-foreground transition-colors"
            title="Refresh current view"
          >
            <RefreshCw className={`h-4 w-4 ${loading || tsLoading || liveGridLoading ? "animate-spin text-accent" : ""}`} />
          </button>
        </div>
      </div>

      {/* Market Breadth & Summary Matrix */}
      {data && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono">
          <div className="rounded-lg border border-line bg-surface-2/40 p-3">
            <div className="text-[10px] uppercase font-sans text-muted font-medium">Market Breadth</div>
            <div className="text-lg font-bold text-foreground mt-0.5 flex items-center justify-between">
              <span>{formatNumber(data.marketBreadth, 1)}%</span>
              <span className="text-xs text-up font-sans">
                {data.totalGainers}▲ / {data.totalLosers}▼
              </span>
            </div>
            <div className="relative mt-2 h-1.5 w-full rounded-full bg-rose-500/40 overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all"
                style={{ width: `${Math.min(100, Math.max(0, data.marketBreadth))}%` }}
              />
            </div>
          </div>

          <div className="rounded-lg border border-line bg-surface-2/40 p-3">
            <div className="text-[10px] uppercase font-sans text-muted font-medium">Top Sector</div>
            <div className="text-sm font-bold text-up mt-0.5 truncate">
              {data.sectors[0]?.sector}
            </div>
            <div className="text-xs font-bold text-up mt-1">
              +{formatNumber(data.sectors[0]?.avgChangePercent, 2)}% avg
            </div>
          </div>

          <div className="rounded-lg border border-line bg-surface-2/40 p-3">
            <div className="text-[10px] uppercase font-sans text-muted font-medium">Lagging Sector</div>
            <div className="text-sm font-bold text-down mt-0.5 truncate">
              {data.sectors[data.sectors.length - 1]?.sector}
            </div>
            <div className="text-xs font-bold text-down mt-1">
              {formatNumber(data.sectors[data.sectors.length - 1]?.avgChangePercent, 2)}% avg
            </div>
          </div>

          <div className="rounded-lg border border-line bg-surface-2/40 p-3">
            <div className="text-[10px] uppercase font-sans text-muted font-medium">Total Tracked</div>
            <div className="text-lg font-bold text-foreground mt-0.5">
              {data.totalStocks} Stocks
            </div>
            <div className="text-[10px] text-muted font-sans mt-1">
              Across {data.sectors.length} NSE Sectors
            </div>
          </div>
        </div>
      )}

      {/* VIEW 1: Treemap Heatmap */}
      {viewMode === "heatmap" && (
        <div className="space-y-4">
          {/* Sector Filter Bar & Stock Actions */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-1.5 overflow-x-auto terminal-scroll pb-1">
              <button
                type="button"
                onClick={() => setSelectedSector("All")}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  selectedSector === "All"
                    ? "border-accent bg-accent/20 text-accent font-bold"
                    : "border-line bg-surface-2 text-secondary hover:border-accent/40"
                }`}
              >
                All Sectors ({filteredSectors.reduce((acc, s) => acc + s.stocks.length, 0)})
              </button>
              {mergedSectors.map((sec) => (
                <button
                  key={sec.sector}
                  type="button"
                  onClick={() => setSelectedSector(sec.sector)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    selectedSector === sec.sector
                      ? "border-accent bg-accent/20 text-accent font-bold"
                      : "border-line bg-surface-2 text-secondary hover:border-accent/40"
                  }`}
                >
                  {sec.sector} ({sec.stocksCount})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative min-w-44 sm:max-w-xs flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search stock in heatmap…"
                  className="w-full rounded-md border border-line bg-surface-2 py-1.5 pl-8 pr-2.5 font-mono text-xs text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setAddSearchQuery("");
                  setSelectedDirectoryItem(null);
                  setAddError(null);
                  setIsAddModalOpen(true);
                }}
                className="flex items-center gap-1 shrink-0 rounded-md bg-rev px-3 py-1.5 text-xs font-bold text-background hover:bg-rev/90 transition-all shadow-xs"
                title="Add any stock to sector heatmap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Stock</span>
              </button>

              {(customRemoved.length > 0 || customAdded.length > 0) && (
                <button
                  type="button"
                  onClick={handleResetStocks}
                  className="flex items-center gap-1 shrink-0 rounded-md border border-line bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-muted hover:text-foreground transition-all"
                  title="Reset all removed and added stocks to defaults"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset ({customRemoved.length + customAdded.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Treemap Sector Cards */}
          <div className="space-y-4">
            {loading ? (
              <div className="flex h-64 w-full flex-col items-center justify-center space-y-2 text-xs text-muted">
                <RefreshCw className="h-6 w-6 animate-spin text-rev" />
                <span>Generating real-time NSE sector heatmap…</span>
              </div>
            ) : (
              filteredSectors.map((group) => {
                const isGroupPos = group.avgChangePercent >= 0;

                return (
                  <div
                    key={group.sector}
                    className="rounded-lg border border-line/80 bg-surface-2/20 p-3.5 sm:p-4 space-y-3"
                  >
                    {/* Sector Header Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/50 pb-2">
                      <div className="flex items-center gap-2">
                        <div
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: group.color || "#38bdf8" }}
                        />
                        <span className="text-xs sm:text-sm font-bold text-foreground font-sans">
                          {group.sector}
                        </span>
                        <span className="font-mono text-[11px] text-muted">
                          ({group.indexName || group.indexSymbol})
                        </span>
                      </div>

                      <div className="flex items-center gap-3 font-mono text-xs">
                        <span className="text-muted text-[11px]">
                          {group.gainersCount}▲ {group.losersCount}▼
                        </span>
                        {metricMode === "standardized" ? (
                          <span
                            className={`font-bold px-2 py-0.5 rounded border text-[11px] ${
                              (group.avgStandardizedPrice ?? 0) >= 0
                                ? "bg-up/10 border-up/30 text-up"
                                : "bg-down/10 border-down/30 text-down"
                            }`}
                          >
                            {(group.avgStandardizedPrice ?? 0) >= 0 ? "+" : ""}
                            {formatNumber(group.avgStandardizedPrice ?? 0, 2)}σ avg
                          </span>
                        ) : (
                          <span
                            className={`font-bold px-2 py-0.5 rounded border text-[11px] ${
                              isGroupPos
                                ? "bg-up/10 border-up/30 text-up"
                                : "bg-down/10 border-down/30 text-down"
                            }`}
                          >
                            {isGroupPos ? "+" : ""}
                            {formatNumber(group.avgChangePercent, 2)}% avg
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Stock Tiles Grid */}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                      {group.stocks.map((st) => {
                        const colorClass = getHeatmapColor(st);
                        const isStPos = st.changePercent >= 0;

                        return (
                          <div
                            key={`${group.sector}-${st.symbol}`}
                            onClick={() => handleStockClick(st.symbol)}
                            className={`relative group cursor-pointer rounded-lg border p-2.5 transition-all hover:scale-[1.03] hover:z-10 hover:shadow-lg ${colorClass}`}
                          >
                            <div className="flex items-start justify-between">
                              <span className="font-mono text-xs font-bold tracking-tight">
                                {st.shortSymbol}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={(e) => handleOpenChart(e, st)}
                                  className="rounded bg-black/40 p-1 opacity-80 group-hover:opacity-100 hover:bg-black/70 transition-all"
                                  title="Open live chart"
                                >
                                  <CandlestickChart className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleRemoveStock(e, st.symbol)}
                                  className="rounded bg-black/40 p-1 opacity-60 group-hover:opacity-100 hover:bg-rose-600 hover:text-white transition-all"
                                  title={`Remove ${st.shortSymbol} from heatmap`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            <div className="text-[10px] truncate opacity-90 font-sans mt-0.5">
                              {st.name}
                            </div>

                            <div className="mt-2 flex items-baseline justify-between font-mono">
                              <div>
                                <span className="text-xs font-bold block">
                                  ₹{formatNumber(st.price, 1)}
                                </span>
                                <span className="text-[10px] opacity-80 font-sans">
                                  {isStPos ? "+" : ""}{formatNumber(st.changePercent, 2)}%
                                </span>
                              </div>
                              <div className="text-right">
                                {metricMode === "standardized" ? (
                                  <span className="inline-block text-xs font-extrabold text-foreground px-1.5 py-0.5 rounded bg-black/40 border border-white/10 shadow-xs">
                                    {(st.standardizedPrice ?? 0) >= 0 ? "+" : ""}{formatNumber(st.standardizedPrice ?? 0, 2)}σ
                                  </span>
                                ) : metricMode === "normalized" ? (
                                  <span className="inline-block text-xs font-extrabold text-foreground px-1.5 py-0.5 rounded bg-black/40 border border-white/10 shadow-xs">
                                    {formatNumber(st.normalizedPrice ?? 100, 1)}
                                  </span>
                                ) : (
                                  <span className="text-xs font-extrabold">
                                    {isStPos ? "+" : ""}{formatNumber(st.changePercent, 2)}%
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: Standardized Multi-Stock Comparison Chart (from plot_stocks) */}
      {viewMode === "standardized_chart" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-2/40 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-foreground">Select Sector to Compare:</span>
              <select
                value={activeChartSector}
                onChange={(e) => setActiveChartSector(e.target.value)}
                className="rounded-md border border-line bg-surface-1 px-3 py-1.5 font-mono text-xs text-foreground focus:border-accent focus:outline-none cursor-pointer"
              >
                {data?.sectors.map((sec) => (
                  <option key={sec.sector} value={sec.sector}>
                    {sec.sector} ({sec.stocksCount} stocks)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted font-mono">
              <span>Normalized % Return (Open = 0.00%)</span>
            </div>
          </div>

          {/* Interactive Checkbox Legend Strip (from plot_stocks checkboxes_html) */}
          {tsData && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-2/20 p-3">
              <span className="text-xs text-muted font-semibold">Toggle Stocks:</span>
              {tsData.series.map((s) => (
                <label
                  key={s.symbol}
                  className={`flex items-center gap-1.5 rounded border px-2 py-1 text-xs font-mono cursor-pointer transition-all ${
                    selectedTraces[s.symbol]
                      ? "border-line bg-surface-2 text-foreground font-bold"
                      : "border-line/40 bg-surface-1/40 text-muted opacity-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={!!selectedTraces[s.symbol]}
                    onChange={(e) =>
                      setSelectedTraces((prev) => ({ ...prev, [s.symbol]: e.target.checked }))
                    }
                    className="accent-accent"
                  />
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                  <span>{s.shortSymbol}</span>
                  <span className={s.currentReturn >= 0 ? "text-up font-bold" : "text-down font-bold"}>
                    ({s.currentReturn >= 0 ? "+" : ""}{formatNumber(s.currentReturn, 1)}%)
                  </span>
                </label>
              ))}
            </div>
          )}

          {/* Chart Canvas */}
          <div className="rounded-lg border border-line bg-surface-2/20 p-4 min-h-[380px]">
            {tsLoading ? (
              <div className="flex h-80 w-full flex-col items-center justify-center space-y-2 text-xs text-muted">
                <RefreshCw className="h-6 w-6 animate-spin text-rev" />
                <span>Computing standardized sector returns for {activeChartSector}…</span>
              </div>
            ) : timeseriesChartData.length === 0 ? (
              <div className="flex h-80 w-full items-center justify-center text-xs text-muted">
                No data available for this sector time range.
              </div>
            ) : (
              <div className="h-96 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={timeseriesChartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262626" opacity={0.6} />
                    <XAxis dataKey="time" stroke="#737373" fontSize={11} tickLine={false} />
                    <YAxis
                      stroke="#737373"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={(v) => `${Number(v).toFixed(1)}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "#f8fafc",
                      }}
                      formatter={(val: any, name: any) => {
                        const s = tsData?.series.find((x) => x.symbol === name);
                        return [`${Number(val).toFixed(2)}%`, s?.shortSymbol || name];
                      }}
                    />
                    <ReferenceLine y={0} stroke="#525252" strokeDasharray="4 4" />
                    {tsData?.series.map((s) => {
                      if (!selectedTraces[s.symbol]) return null;
                      return (
                        <Line
                          key={s.symbol}
                          type="monotone"
                          dataKey={s.symbol}
                          stroke={s.color}
                          strokeWidth={2}
                          dot={false}
                          name={s.symbol}
                        />
                      );
                    })}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: Real-Time Live Market Grid (from dash_apps.py) */}
      {viewMode === "live_grid" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-2/40 p-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-foreground">Sector Stream:</span>
              <select
                value={activeGridSector}
                onChange={(e) => setActiveGridSector(e.target.value)}
                className="rounded-md border border-line bg-surface-1 px-3 py-1.5 font-mono text-xs text-foreground focus:border-accent focus:outline-none cursor-pointer"
              >
                {data?.sectors.map((sec) => (
                  <option key={sec.sector} value={sec.sector}>
                    {sec.sector}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs text-muted font-mono cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                  className="accent-up"
                />
                <span>Auto-refresh (45s)</span>
              </label>
              <span className="rounded bg-up/10 border border-up/30 px-2 py-0.5 text-[10px] font-bold text-up flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-up animate-pulse" />
                Live Intraday Stream
              </span>
            </div>
          </div>

          {/* 3x3 Live Stock Grid (from dash_apps.py layout) */}
          {liveGridLoading && !liveGridData ? (
            <div className="flex h-72 w-full flex-col items-center justify-center space-y-2 text-xs text-muted">
              <RefreshCw className="h-6 w-6 animate-spin text-rev" />
              <span>Fetching bulk live intraday 1m/5m candles for {activeGridSector}…</span>
            </div>
          ) : !liveGridData?.stocks.length ? (
            <div className="rounded-lg border border-line p-8 text-center text-xs text-muted">
              No live candle data currently available.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {liveGridData.stocks.map((item) => {
                const isPos = item.changePercent >= 0;
                return (
                  <div
                    key={item.symbol}
                    onClick={() => handleStockClick(item.symbol)}
                    className="cursor-pointer rounded-lg border border-line bg-surface-2/30 p-3.5 transition-all hover:border-accent hover:shadow-lg space-y-2"
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-sm font-bold text-foreground">
                            {item.shortSymbol}
                          </span>
                          <span className="text-[10px] text-muted font-mono">INR</span>
                        </div>
                        <div className="text-[11px] text-secondary truncate max-w-44 font-sans">
                          {item.name}
                        </div>
                      </div>

                      <div className="text-right font-mono">
                        <div className="text-sm font-bold text-foreground">
                          ₹{formatNumber(item.currentPrice, 2)}
                        </div>
                        <div className={`text-xs font-bold ${isPos ? "text-up" : "text-down"}`}>
                          {isPos ? "+" : ""}
                          {formatNumber(item.changePercent, 2)}%
                        </div>
                      </div>
                    </div>

                    {/* Mini Intraday Candlestick / Area Chart with Dashed Current Price Line */}
                    <div className="h-36 w-full rounded border border-line/40 bg-surface-1/60 p-1">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={item.points} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                          <XAxis dataKey="time" stroke="#525252" fontSize={9} tickLine={false} />
                          <YAxis domain={["auto", "auto"]} stroke="#525252" fontSize={9} tickLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0f172a",
                              borderColor: "#334155",
                              borderRadius: "6px",
                              fontSize: "11px",
                            }}
                            formatter={(val: any) => [`₹${Number(val).toFixed(2)}`, "Price"]}
                          />
                          {/* Dashed Horizontal Current Price Benchmark Line (exact same as dash_apps.py) */}
                          <ReferenceLine
                            y={item.currentPrice}
                            stroke="#ef4444"
                            strokeDasharray="3 3"
                          />
                          <Area
                            type="monotone"
                            dataKey="close"
                            stroke={isPos ? "#22c55e" : "#ef4444"}
                            fill={isPos ? "#22c55e20" : "#ef444420"}
                            strokeWidth={1.5}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Footer Info */}
                    <div className="flex items-center justify-between text-[10px] font-mono text-muted pt-1 border-t border-line/40">
                      <span>High: ₹{formatNumber(item.high, 1)}</span>
                      <span>Low: ₹{formatNumber(item.low, 1)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 4: Sector Relative Performance Rankings */}
      {viewMode === "rankings" && (
        <div className="rounded-lg border border-line bg-surface-2/20 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              NSE Sector Relative Performance Matrix ({metricMode === "standardized" ? "Standardized Z-Score σ" : "% Return"})
            </h3>
            <span className="text-[11px] font-mono text-muted">Period: {period.toUpperCase()}</span>
          </div>

          <div className="h-96 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={mergedSectors.map((s) => ({
                  name: s.sector,
                  shortName: s.indexName || s.sector,
                  value: metricMode === "standardized" ? (s.avgStandardizedPrice ?? 0) : s.avgChangePercent,
                }))}
                layout="vertical"
                margin={{ top: 10, right: 20, left: 60, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#262626" opacity={0.6} />
                <XAxis
                  type="number"
                  stroke="#737373"
                  fontSize={11}
                  tickFormatter={(v) => (metricMode === "standardized" ? `${v}σ` : `${v}%`)}
                />
                <YAxis dataKey="shortName" type="category" stroke="#737373" fontSize={11} tickLine={false} width={130} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "#f8fafc",
                  }}
                  formatter={(val: any) => [
                    metricMode === "standardized" ? `${Number(val).toFixed(2)}σ` : `${Number(val).toFixed(2)}%`,
                    metricMode === "standardized" ? "Avg Standardized Score" : "Avg Return",
                  ]}
                />
                <ReferenceLine x={0} stroke="#525252" />
                <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                  {mergedSectors.map((entry, index) => {
                    const val = metricMode === "standardized" ? (entry.avgStandardizedPrice ?? 0) : entry.avgChangePercent;
                    return <Cell key={`cell-${index}`} fill={val >= 0 ? "#22c55e" : "#ef4444"} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* VIEW 5: Tabular Matrix (from combined_sector.html) */}
      {viewMode === "table" && (
        <div className="overflow-x-auto terminal-scroll rounded-lg border border-line">
          <table className="w-full text-left font-mono text-[11px]">
            <thead className="border-b border-line bg-surface-2/60 text-[10px] uppercase text-muted font-sans font-medium">
              <tr>
                <th className="py-2 px-3">Stock</th>
                <th className="py-2 px-3">Sector</th>
                <th className="py-2 px-3 text-right">Price</th>
                <th className="py-2 px-3 text-right">Change</th>
                <th className="py-2 px-3 text-right">% Change</th>
                <th className="py-2 px-3 text-right">Std Score (σ)</th>
                <th className="py-2 px-3 text-right">Base 100</th>
                <th className="py-2 px-3 text-right">Day High</th>
                <th className="py-2 px-3 text-right">Day Low</th>
                <th className="py-2 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/40 text-secondary">
              {filteredSectors.flatMap((g) => g.stocks).map((st, idx) => {
                const isPos = st.changePercent >= 0;
                const stdVal = st.standardizedPrice ?? 0;
                return (
                  <tr key={`${st.sector}-${st.symbol}-${idx}`} className="hover:bg-surface-2/40 transition-colors">
                    <td className="py-2 px-3 text-foreground font-sans">
                      <div className="font-bold font-mono">{st.shortSymbol}</div>
                      <div className="text-[10px] text-muted truncate max-w-xs">{st.name}</div>
                    </td>
                    <td className="py-2 px-3 font-sans text-muted">{st.sector}</td>
                    <td className="py-2 px-3 text-right font-bold text-foreground">
                      ₹{formatNumber(st.price, 2)}
                    </td>
                    <td className={`py-2 px-3 text-right font-bold ${isPos ? "text-up" : "text-down"}`}>
                      {isPos ? "+" : ""}₹{formatNumber(st.change, 2)}
                    </td>
                    <td className={`py-2 px-3 text-right font-bold ${isPos ? "text-up" : "text-down"}`}>
                      {isPos ? "+" : ""}{formatNumber(st.changePercent, 2)}%
                    </td>
                    <td className={`py-2 px-3 text-right font-bold font-mono ${stdVal >= 0 ? "text-up" : "text-down"}`}>
                      {stdVal >= 0 ? "+" : ""}{formatNumber(stdVal, 2)}σ
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-foreground font-semibold">
                      {formatNumber(st.normalizedPrice ?? 100, 1)}
                    </td>
                    <td className="py-2 px-3 text-right text-foreground">
                      ₹{formatNumber(st.dayHigh || st.price, 2)}
                    </td>
                    <td className="py-2 px-3 text-right text-foreground">
                      ₹{formatNumber(st.dayLow || st.price, 2)}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => handleOpenChart(e, st)}
                          className="rounded border border-line bg-surface-2 px-2 py-1 text-[10px] font-sans font-semibold text-rev hover:bg-rev/10 transition-colors"
                        >
                          Chart
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStockClick(st.symbol)}
                          className="rounded bg-rev px-2 py-1 text-[10px] font-sans font-bold text-background hover:bg-rev/90 transition-colors"
                        >
                          Forecast
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleRemoveStock(e, st.symbol)}
                          className="rounded border border-line bg-surface-2 p-1 text-muted hover:text-down hover:border-down/40 transition-colors"
                          title={`Remove ${st.shortSymbol}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Stock to Sector Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg rounded-xl border border-border bg-surface-1 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="rounded-lg bg-rev/15 p-1.5 border border-rev/30">
                  <Plus className="h-4 w-4 text-rev" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Add Stock to Sector Heatmap</h3>
                  <p className="text-[11px] text-muted-foreground">Search by company name or type ticker symbol</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Company Search with Suggestions */}
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Company Name or Symbol
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={addSearchQuery}
                    onChange={(e) => {
                      setAddSearchQuery(e.target.value);
                      setSelectedDirectoryItem(null);
                    }}
                    placeholder="e.g. Tata Power, Zomato, Kaynes, PIDILITIND.NS…"
                    className="h-9 w-full rounded-md border border-input bg-surface-2 pl-9 pr-3 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:border-rev focus:outline-none"
                  />
                </div>

                {/* Company Name Autocomplete List */}
                {addSearchQuery.trim().length > 0 && !selectedDirectoryItem && (
                  <div className="mt-1.5 max-h-44 overflow-y-auto rounded-lg border border-border bg-surface-2 p-1 divide-y divide-border/40 terminal-scroll">
                    {searchStockDirectory(addSearchQuery, 6).map((item) => (
                      <button
                        key={item.symbol}
                        type="button"
                        onClick={() => {
                          setSelectedDirectoryItem(item);
                          setAddSearchQuery(item.name);
                        }}
                        className="w-full flex items-center justify-between p-2 rounded text-left hover:bg-surface-3 transition-colors text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-semibold text-foreground truncate block">{item.name}</span>
                          <span className="text-[10px] text-muted-foreground">{item.sector}</span>
                        </div>
                        <span className="font-mono text-[11px] font-bold text-rev shrink-0">
                          {item.symbol}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Selected Target Sector */}
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Target Sector Group
                </label>
                <select
                  value={selectedAddSector}
                  onChange={(e) => setSelectedAddSector(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-surface-2 px-3 text-xs text-foreground focus:border-rev focus:outline-none cursor-pointer"
                >
                  {mergedSectors.map((s) => (
                    <option key={s.sector} value={s.sector}>
                      {s.sector}
                    </option>
                  ))}
                </select>
              </div>

              {addError && (
                <div className="rounded-md bg-down/10 border border-down/30 p-2 text-xs text-down">
                  {addError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isAddingStock}
                onClick={handleConfirmAddStock}
                className="flex items-center gap-1.5 rounded-md bg-rev px-4 py-1.5 text-xs font-bold text-background hover:bg-rev/90 transition-all disabled:opacity-50"
              >
                {isAddingStock ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Adding Live Data…</span>
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Add to Sector Heatmap</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Single Stock Chart Modal */}
      <NiftyStockChartModal
        symbol={selectedChartStock?.symbol ?? null}
        name={selectedChartStock?.name}
        isOpen={chartModalOpen}
        onClose={() => setChartModalOpen(false)}
        onForecastClick={handleStockClick}
      />
    </section>
  );
}

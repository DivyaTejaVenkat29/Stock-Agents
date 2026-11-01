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
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Compass,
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
import { SectorRrgQuadrant } from "@/components/SectorRrgQuadrant";
import dynamic from "next/dynamic";

const PlotlyStandardizedSectorChart = dynamic(
  () => import("@/components/PlotlyStandardizedSectorChart"),
  { ssr: false }
);
import {
  addStockToSector,
  fetchLiveMarketGrid,
  fetchSectorHeatmap,
  fetchSectorTimeseries,
  fetchStockChart,
  removeStockFromSector,
  resetSectorStocks,
} from "@/lib/api";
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

function getSmoothSplinePath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  if (points.length === 2)
    return `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)} L ${points[1].x.toFixed(1)},${points[1].y.toFixed(1)}`;

  // For high-density full-day 1m data (>40 points), fast polyline path renders at 60fps
  if (points.length > 40) {
    return `M ${points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L ")}`;
  }

  let d = `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

function MiniStockSparkline({
  points,
  isPositive,
  dayLow,
  dayHigh,
  currentPrice,
  openPrice,
  height = 48,
}: {
  points?: number[];
  isPositive: boolean;
  dayLow?: number | null;
  dayHigh?: number | null;
  currentPrice: number;
  openPrice?: number | null;
  height?: number;
}) {
  const pts = useMemo(() => {
    if (points && points.length >= 2) {
      return points;
    }
    const low = dayLow && dayLow > 0 ? dayLow : currentPrice * 0.985;
    const high = dayHigh && dayHigh > 0 ? dayHigh : currentPrice * 1.015;
    const open = openPrice && openPrice > 0 ? openPrice : isPositive
      ? currentPrice - (high - low) * 0.5
      : currentPrice + (high - low) * 0.5;

    // Generate 60 realistic 1-minute fluctuating ticks across session if initial load is pending
    const count = 60;
    const generated: number[] = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const trend = open + (currentPrice - open) * t;
      const wave = Math.sin(t * Math.PI * 4) * ((high - low) * 0.25);
      const microNoise = Math.sin(i * 2.1) * ((high - low) * 0.08);
      const val = Math.max(low, Math.min(high, trend + wave + microNoise));
      generated.push(Number(val.toFixed(2)));
    }
    generated[0] = open;
    generated[count - 1] = currentPrice;
    return generated;
  }, [points, dayLow, dayHigh, currentPrice, openPrice, isPositive]);

  const { pathD, areaD, openY, lastPt, firstPt, minPt, maxPt, strokeColor, glowColor, gradientId } = useMemo(() => {
    const W = 260;
    const H = height;
    const minVal = Math.min(...pts);
    const maxVal = Math.max(...pts);
    const rawSpread = maxVal - minVal;
    const spread = rawSpread > 0 ? rawSpread : currentPrice * 0.015 || 1;

    // Tight vertical padding (6%) so micro up-down 1-minute ticks fill the vertical height
    const yMin = minVal - spread * 0.06;
    const yMax = maxVal + spread * 0.06;
    const yRange = yMax - yMin;

    const pointObjects = pts.map((val, idx) => ({
      x: Number(((idx / Math.max(pts.length - 1, 1)) * W).toFixed(1)),
      y: Number(Math.max(2, Math.min(H - 2, H - ((val - yMin) / yRange) * H)).toFixed(1)),
    }));

    const path = pointObjects.length > 0
      ? `M ${pointObjects.map((p) => `${p.x},${p.y}`).join(" L ")}`
      : "";

    const first = pointObjects[0] || { x: 0, y: H / 2 };
    const last = pointObjects[pointObjects.length - 1] || { x: W, y: H / 2 };
    const area = pointObjects.length > 0
      ? `M ${first.x},${first.y} L ${pointObjects.map((p) => `${p.x},${p.y}`).join(" L ")} L ${last.x},${H} L ${first.x},${H} Z`
      : "";

    // Highest price (lowest y coordinate) and lowest price (highest y coordinate)
    let bestHigh = pointObjects[0];
    let bestLow = pointObjects[0];
    for (const p of pointObjects) {
      if (p.y < bestHigh.y) bestHigh = p;
      if (p.y > bestLow.y) bestLow = p;
    }

    const refOpen = openPrice ?? pts[0] ?? currentPrice;
    const computedOpenY = Number(Math.max(2, Math.min(H - 2, H - ((refOpen - yMin) / yRange) * H)).toFixed(1));

    // High-contrast neon hues tailored for dark background
    const stroke = isPositive ? "#4ade80" : "#fb7185";
    const glow = isPositive ? "rgba(74, 222, 128, 0.5)" : "rgba(251, 113, 133, 0.5)";
    const id = `mini-grad-${Math.random().toString(36).substring(2, 9)}`;

    return {
      pathD: path,
      areaD: area,
      openY: computedOpenY,
      lastPt: last,
      firstPt: first,
      minPt: bestLow,
      maxPt: bestHigh,
      strokeColor: stroke,
      glowColor: glow,
      gradientId: id,
    };
  }, [pts, height, openPrice, currentPrice, isPositive]);

  return (
    <div className="relative w-full overflow-hidden">
      <svg
        viewBox={`0 0 260 ${height}`}
        className="w-full block overflow-visible transition-transform duration-200"
        style={{ height: `${height}px`, filter: `drop-shadow(0 0 3px ${glowColor})` }}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity={0.4} />
            <stop offset="70%" stopColor={strokeColor} stopOpacity={0.08} />
            <stop offset="100%" stopColor={strokeColor} stopOpacity={0.0} />
          </linearGradient>
        </defs>

        {/* Dashed Session Open Baseline for Instant Directional Clarity */}
        <line
          x1="0"
          y1={openY}
          x2="260"
          y2={openY}
          stroke="#ffffff"
          strokeDasharray="3 3"
          strokeOpacity="0.45"
          strokeWidth="0.9"
        />

        {/* Shaded Gradient Area Under 1-Minute Intraday Curve */}
        {areaD && <path d={areaD} fill={`url(#${gradientId})`} />}

        {/* High-Precision 1-Minute Price Path */}
        {pathD && (
          <path
            d={pathD}
            fill="none"
            stroke={strokeColor}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Session High Extrema Marker Dot */}
        {maxPt && (
          <circle
            cx={maxPt.x}
            cy={maxPt.y}
            r="2.2"
            fill="#4ade80"
            stroke="#ffffff"
            strokeWidth="0.75"
          />
        )}

        {/* Session Low Extrema Marker Dot */}
        {minPt && (
          <circle
            cx={minPt.x}
            cy={minPt.y}
            r="2.2"
            fill="#fb7185"
            stroke="#ffffff"
            strokeWidth="0.75"
          />
        )}

        {/* Live Market Close Tick with Pulsing Radar Effect */}
        {lastPt && (
          <>
            <circle
              cx={lastPt.x}
              cy={lastPt.y}
              r="4"
              fill={strokeColor}
              className="animate-ping opacity-60"
            />
            <circle
              cx={lastPt.x}
              cy={lastPt.y}
              r="2.2"
              fill="#ffffff"
            />
          </>
        )}
      </svg>
    </div>
  );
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
  const [viewMode, setViewMode] = useState<"heatmap" | "standardized_chart" | "live_grid" | "rankings" | "table" | "rrg">("heatmap");

  // Standardized Multi-Stock Comparison Chart State (from plot_stocks)
  const [tsData, setTsData] = useState<SectorTimeseriesResponse | null>(null);
  const [tsLoading, setTsLoading] = useState(false);
  const [activeChartSector, setActiveChartSector] = useState<string>("Banking (Private & PSU)");
  const [selectedTraces, setSelectedTraces] = useState<Record<string, boolean>>({});
  const [timeseriesMode, setTimeseriesMode] = useState<"price" | "percent" | "standardized">("standardized");
  const [plotlyTheme, setPlotlyTheme] = useState<"plotly_light" | "terminal_dark">("plotly_light");
  const [chartEngine, setChartEngine] = useState<"plotly" | "recharts">("plotly");
  const [hoveredSymbol, setHoveredSymbol] = useState<string | null>(null);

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
    // Remove permanently via backend
    removeStockFromSector(symbol, "").catch(() => {});
    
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
    resetSectorStocks().catch(() => {});
    setCustomRemoved([]);
    setCustomAdded([]);
    try {
      localStorage.removeItem("qf_sector_removed_stocks");
      localStorage.removeItem("qf_sector_added_stocks");
    } catch {
      // Ignore
    }
    loadHeatmap(period);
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
      // Fetch live price & 1m metrics for the newly added stock
      const chartRes = await fetchStockChart(cleanSym, "1d", "1m");
      const closes = chartRes.points
        .map((p) => p.close)
        .filter((v): v is number => v !== null && v !== undefined && v > 0);

      let stdScore = 0;
      if (closes.length >= 2) {
        const mean = closes.reduce((a, b) => a + b, 0) / closes.length;
        const variance = closes.reduce((acc, c) => acc + Math.pow(c - mean, 2), 0) / closes.length;
        const std = Math.sqrt(variance);
        if (std > 1e-4) {
          stdScore = Number(((chartRes.currentPrice - mean) / std).toFixed(2));
        }
      }
      if (stdScore === 0 && chartRes.changePercent) {
        stdScore = Number((chartRes.changePercent / 1.5).toFixed(2));
      }

      const newItem: SectorHeatmapStockItem = {
        symbol: cleanSym,
        shortSymbol: cleanSym.replace(".NS", "").replace(".BO", ""),
        name: selectedDirectoryItem?.name || chartRes.shortName || cleanSym,
        sector: selectedAddSector,
        price: chartRes.currentPrice || 100,
        change: chartRes.change || 0,
        changePercent: chartRes.changePercent || 0,
        standardizedPrice: stdScore,
        normalizedPrice: Number((100 + (chartRes.changePercent || 0)).toFixed(2)),
        dayHigh: chartRes.high || chartRes.currentPrice,
        dayLow: chartRes.low || chartRes.currentPrice,
        volume: chartRes.points.reduce((acc, p) => acc + p.volume, 0) || 100000,
        sparkline: closes.length > 0 ? closes : undefined,
        currency: chartRes.currency || "INR",
      };

      // Un-remove if it was previously removed
      if (customRemoved.includes(cleanSym)) {
        saveCustomRemoved(customRemoved.filter((s) => s !== cleanSym));
      }

      // Persist permanently in backend sector taxonomy
      addStockToSector(cleanSym, selectedAddSector, newItem.name).catch(() => {});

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
        standardizedPrice: 0,
        normalizedPrice: 100,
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

  // Auto-refresh interval for Live Market Data (Heatmap & Grid polling)
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      if (viewMode === "live_grid") {
        loadLiveGrid(activeGridSector);
      } else if (viewMode === "standardized_chart") {
        loadTimeseries(activeChartSector, period);
      } else {
        // Refresh heatmap silently without flickering
        fetchSectorHeatmap(period)
          .then((res) => setData(res))
          .catch(() => {});
      }
    }, 45000); // 45 seconds live market polling
    return () => clearInterval(timer);
  }, [viewMode, autoRefresh, activeGridSector, activeChartSector, period]);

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

  const navigateToSector = (sectorName: string) => {
    if (!sectorName) return;
    setSearchQuery("");
    if (viewMode !== "heatmap") {
      setViewMode("heatmap");
    }

    const nextSector = selectedSector === sectorName ? "All" : sectorName;
    setSelectedSector(nextSector);
    setActiveChartSector(sectorName);
    setActiveGridSector(sectorName);

    setTimeout(() => {
      const sanitizedId = `sector-group-${sectorName.replace(/[^a-zA-Z0-9]/g, "-")}`;
      const el = document.getElementById(sanitizedId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        el.classList.add("ring-2", "ring-accent/70");
        setTimeout(() => {
          el.classList.remove("ring-2", "ring-accent/70");
        }, 1800);
      }
    }, 120);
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
      const rawAllStocks = [...existingStocks, ...extraStocks];
      const changes = rawAllStocks.map((s) => s.changePercent);
      const meanChange = changes.length > 0 ? changes.reduce((a, b) => a + b, 0) / changes.length : 0;
      const variance = changes.length > 0 ? changes.reduce((acc, c) => acc + Math.pow(c - meanChange, 2), 0) / changes.length : 1;
      const stdDev = Math.sqrt(variance) || 1.0;

      const allSectorStocks = rawAllStocks.map((st) => {
        let zScore = st.standardizedPrice;
        if (zScore === undefined || (zScore === 0 && st.changePercent !== 0)) {
          zScore = Number(((st.changePercent - meanChange) / stdDev).toFixed(2));
        }
        let norm = st.normalizedPrice;
        if (norm === undefined || norm === 100) {
          norm = Number((100 + st.changePercent).toFixed(2));
        }
        return {
          ...st,
          standardizedPrice: zScore,
          normalizedPrice: norm,
        };
      });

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
          const pctVal = s.data[idx] ?? 0;
          const stdVal = s.stdData?.[idx] ?? pctVal;
          const rawVal = s.rawPrices?.[idx] ?? 0;

          row[s.symbol] = timeseriesMode === "price" ? rawVal : timeseriesMode === "standardized" ? stdVal : pctVal;
          row[`${s.symbol}_raw`] = rawVal;
          row[`${s.symbol}_std`] = stdVal;
          row[`${s.symbol}_pct`] = pctVal;
        }
      });
      return row;
    });
  }, [tsData, selectedTraces, timeseriesMode]);

  const getHeatmapColor = (st: SectorHeatmapStockItem) => {
    if (metricMode === "standardized") {
      const z = st.standardizedPrice ?? 0;
      if (z >= 1.5) return "bg-emerald-600 border-emerald-500 text-white shadow-sm";
      if (z >= 0.5) return "bg-emerald-700/90 border-emerald-600/80 text-emerald-100";
      if (z > 0.0) return "bg-emerald-950/70 border-emerald-600/40 text-emerald-300";
      if (z < -1.5) return "bg-rose-600 border-rose-500 text-white shadow-sm";
      if (z <= -0.5) return "bg-rose-700/90 border-rose-600/80 text-rose-100";
      if (z < 0.0) return "bg-rose-950/70 border-rose-600/40 text-rose-300";
      
      // If z is 0.0, fallback to changePercent
      if (st.changePercent > 0) return "bg-emerald-950/70 border-emerald-600/40 text-emerald-300";
      if (st.changePercent < 0) return "bg-rose-950/70 border-rose-600/40 text-rose-300";
      return "bg-surface-2 border-line text-muted";
    } else if (metricMode === "normalized") {
      const n = (st.normalizedPrice ?? 100) - 100;
      if (n >= 3.0) return "bg-emerald-600 border-emerald-500 text-white shadow-sm";
      if (n >= 1.0) return "bg-emerald-700/90 border-emerald-600/80 text-emerald-100";
      if (n > 0.0) return "bg-emerald-950/70 border-emerald-600/40 text-emerald-300";
      if (n <= -3.0) return "bg-rose-600 border-rose-500 text-white shadow-sm";
      if (n <= -1.0) return "bg-rose-700/90 border-rose-600/80 text-rose-100";
      if (n < 0.0) return "bg-rose-950/70 border-rose-600/40 text-rose-300";
      return "bg-surface-2 border-line text-muted";
    } else {
      const pct = st.changePercent;
      if (pct >= 3.0) return "bg-emerald-600 border-emerald-500 text-white shadow-sm";
      if (pct >= 1.5) return "bg-emerald-700/90 border-emerald-600/80 text-emerald-100";
      if (pct > 0.0) return "bg-emerald-950/70 border-emerald-600/40 text-emerald-300";
      if (pct <= -3.0) return "bg-rose-600 border-rose-500 text-white shadow-sm";
      if (pct <= -1.5) return "bg-rose-700/90 border-rose-600/80 text-rose-100";
      if (pct < 0.0) return "bg-rose-950/70 border-rose-600/40 text-rose-300";
      return "bg-surface-2 border-line text-muted";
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
            <button
              type="button"
              onClick={() => setViewMode("rrg")}
              className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-all shrink-0 ${
                viewMode === "rrg" ? "bg-indigo-500/25 text-indigo-300 font-bold border border-indigo-500/40 shadow-xs" : "text-muted hover:text-foreground"
              }`}
            >
              <Compass className="h-3.5 w-3.5 text-indigo-400" />
              <span>RRG Quadrants</span>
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

          {/* Top Sector Button */}
          <button
            type="button"
            onClick={() => {
              const top = data.sectors[0]?.sector;
              if (top) navigateToSector(top);
            }}
            className={`group relative rounded-lg border p-3 text-left transition-all duration-200 cursor-pointer focus:outline-none hover:scale-[1.01] hover:shadow-lg ${
              selectedSector === data.sectors[0]?.sector
                ? "border-emerald-500 bg-emerald-950/30 ring-1 ring-emerald-500/50"
                : "border-line/80 bg-surface-2/40 hover:border-emerald-500/50 hover:bg-emerald-950/20"
            }`}
            title={`Click to view ${data.sectors[0]?.sector} sector`}
          >
            <div className="flex items-center justify-between text-[10px] uppercase font-sans text-muted font-medium">
              <span>Top Sector</span>
              <span className="flex items-center gap-0.5 text-[9px] font-bold text-emerald-400 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">
                {selectedSector === data.sectors[0]?.sector ? "Active" : "View"} <ArrowUpRight className="h-3 w-3" />
              </span>
            </div>
            <div className="text-sm font-bold text-up mt-0.5 truncate group-hover:text-emerald-300 transition-colors">
              {data.sectors[0]?.sector}
            </div>
            <div className="text-xs font-bold text-up mt-1 flex items-center justify-between">
              <span>+{formatNumber(data.sectors[0]?.avgChangePercent, 2)}% avg</span>
              <span className="text-[10px] font-normal text-muted group-hover:text-foreground transition-colors font-sans">
                {data.sectors[0]?.stocks?.length || data.sectors[0]?.stocksCount || 0} stocks
              </span>
            </div>
          </button>

          {/* Lagging Sector Button */}
          <button
            type="button"
            onClick={() => {
              const lagging = data.sectors[data.sectors.length - 1]?.sector;
              if (lagging) navigateToSector(lagging);
            }}
            className={`group relative rounded-lg border p-3 text-left transition-all duration-200 cursor-pointer focus:outline-none hover:scale-[1.01] hover:shadow-lg ${
              selectedSector === data.sectors[data.sectors.length - 1]?.sector
                ? "border-rose-500 bg-rose-950/30 ring-1 ring-rose-500/50"
                : "border-line/80 bg-surface-2/40 hover:border-rose-500/50 hover:bg-rose-950/20"
            }`}
            title={`Click to view ${data.sectors[data.sectors.length - 1]?.sector} sector`}
          >
            <div className="flex items-center justify-between text-[10px] uppercase font-sans text-muted font-medium">
              <span>Lagging Sector</span>
              <span className="flex items-center gap-0.5 text-[9px] font-bold text-rose-400 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">
                {selectedSector === data.sectors[data.sectors.length - 1]?.sector ? "Active" : "View"} <ArrowDownRight className="h-3 w-3" />
              </span>
            </div>
            <div className="text-sm font-bold text-down mt-0.5 truncate group-hover:text-rose-300 transition-colors">
              {data.sectors[data.sectors.length - 1]?.sector}
            </div>
            <div className="text-xs font-bold text-down mt-1 flex items-center justify-between">
              <span>{formatNumber(data.sectors[data.sectors.length - 1]?.avgChangePercent, 2)}% avg</span>
              <span className="text-[10px] font-normal text-muted group-hover:text-foreground transition-colors font-sans">
                {data.sectors[data.sectors.length - 1]?.stocks?.length || data.sectors[data.sectors.length - 1]?.stocksCount || 0} stocks
              </span>
            </div>
          </button>

          {/* Total Tracked Button */}
          <button
            type="button"
            onClick={() => {
              setSelectedSector("All");
              setSearchQuery("");
              if (viewMode !== "heatmap") setViewMode("heatmap");
            }}
            className="group rounded-lg border border-line/80 bg-surface-2/40 p-3 text-left transition-all duration-200 hover:border-accent/50 hover:bg-surface-2/80 hover:scale-[1.01] hover:shadow-md cursor-pointer"
            title="View all NSE sectors in heatmap"
          >
            <div className="flex items-center justify-between text-[10px] uppercase font-sans text-muted font-medium">
              <span>Total Tracked</span>
              <span className="text-[9px] text-accent opacity-70 group-hover:opacity-100 font-sans font-bold">
                Show All
              </span>
            </div>
            <div className="text-lg font-bold text-foreground mt-0.5 group-hover:text-accent transition-colors">
              {data.totalStocks} Stocks
            </div>
            <div className="text-[10px] text-muted font-sans mt-1">
              Across {data.sectors.length} NSE Sectors
            </div>
          </button>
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
                    id={`sector-group-${group.sector.replace(/[^a-zA-Z0-9]/g, "-")}`}
                    className="rounded-lg border border-line/80 bg-surface-2/20 p-3.5 sm:p-4 space-y-3 transition-all duration-300"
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
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                      {group.stocks.map((st) => {
                        const colorClass = getHeatmapColor(st);
                        const isStZero = Math.abs(st.changePercent) < 0.005;
                        const isStPos = st.changePercent > 0;
                        const sessionOpen = st.openPrice ?? (st.sparkline?.[0] ?? (st.price - st.change));

                        return (
                          <div
                            key={`${group.sector}-${st.symbol}`}
                            onClick={() => handleStockClick(st.symbol)}
                            className={`relative group cursor-pointer rounded-lg border p-2.5 transition-all duration-150 hover:scale-[1.02] hover:z-10 hover:shadow-xl ${colorClass} flex flex-col justify-between`}
                          >
                            {/* Header: Ticker & Actions */}
                            <div>
                              <div className="flex items-start justify-between">
                                <span className="font-mono text-xs font-bold tracking-tight">
                                  {st.shortSymbol}
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={(e) => handleOpenChart(e, st)}
                                    className="rounded bg-black/40 p-1 opacity-80 group-hover:opacity-100 hover:bg-black/70 hover:text-cyan-400 transition-all"
                                    title="Open live OHLC & 1m candlestick chart"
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

                              <div className="text-[10px] truncate opacity-85 font-sans mt-0.5">
                                {st.name}
                              </div>
                            </div>

                            {/* Price & Primary Performance Metric Row */}
                            <div className="mt-2 flex items-center justify-between font-mono">
                              <div>
                                <span className="text-xs font-bold block leading-tight">
                                  ₹{formatNumber(st.price, 1)}
                                </span>
                                <span className={`text-[10px] font-semibold leading-tight flex items-center gap-0.5 ${isStZero ? "text-slate-300" : isStPos ? "text-emerald-300" : "text-rose-300"}`}>
                                  {isStZero ? null : isStPos ? <ArrowUpRight className="h-2.5 w-2.5" /> : <ArrowDownRight className="h-2.5 w-2.5" />}
                                  {isStPos ? "+" : ""}{formatNumber(st.changePercent, 2)}%
                                </span>
                              </div>

                              <div className="text-right shrink-0">
                                {metricMode === "standardized" ? (
                                  <span className="inline-block text-[11px] font-mono font-extrabold text-white px-1.5 py-0.5 rounded bg-black/50 border border-white/15 shadow-xs">
                                    {(st.standardizedPrice ?? 0) >= 0 ? "+" : ""}{formatNumber(st.standardizedPrice ?? 0, 2)}σ
                                  </span>
                                ) : metricMode === "normalized" ? (
                                  <span className="inline-block text-[11px] font-mono font-extrabold text-white px-1.5 py-0.5 rounded bg-black/50 border border-white/15 shadow-xs">
                                    {formatNumber(st.normalizedPrice ?? 100, 1)}
                                  </span>
                                ) : (
                                  <span className="inline-block text-[11px] font-mono font-extrabold text-white px-1.5 py-0.5 rounded bg-black/50 border border-white/15 shadow-xs">
                                    {isStPos ? "+" : ""}{formatNumber(st.changePercent, 2)}%
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Dedicated Dark High-Contrast 1-Minute Intraday Viewfinder */}
                            <div className="mt-2.5 rounded-lg bg-black/80 border border-white/20 p-2 shadow-inner">
                              <div className="flex items-center justify-between text-[9px] font-mono text-white/80 mb-1 px-0.5">
                                <span className="flex items-center gap-1.5 font-bold text-cyan-300">
                                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
                                  1-MIN TICKS
                                </span>
                                <span className="text-white/60 text-[8.5px]">Open: ₹{formatNumber(sessionOpen, 1)}</span>
                              </div>
                              <MiniStockSparkline
                                points={st.sparkline}
                                isPositive={isStPos}
                                dayLow={st.dayLow}
                                dayHigh={st.dayHigh}
                                currentPrice={st.price}
                                openPrice={sessionOpen}
                                height={48}
                              />
                              <div className="flex items-center justify-between text-[8.5px] font-mono mt-1.5 px-0.5 pt-1 border-t border-white/15">
                                <span title="Day Low" className="text-rose-300 font-bold">L: ₹{formatNumber(st.dayLow ?? st.price, 1)}</span>
                                <span className="text-[8px] text-white/50">{st.sparkline && st.sparkline.length > 2 ? `${st.sparkline.length} ticks` : "1m stream"}</span>
                                <span title="Day High" className="text-emerald-300 font-bold">H: ₹{formatNumber(st.dayHigh ?? st.price, 1)}</span>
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
          {/* Header Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 sm:p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <span className="text-xs font-mono text-muted-foreground uppercase block font-semibold">
                  Sector Benchmark
                </span>
                <select
                  value={activeChartSector}
                  onChange={(e) => {
                    setActiveChartSector(e.target.value);
                    loadTimeseries(e.target.value, period);
                  }}
                  className="rounded-lg border border-border bg-surface-1 px-3 py-1.5 font-mono text-xs font-bold text-foreground focus:border-accent focus:outline-none cursor-pointer mt-0.5"
                >
                  {data?.sectors.map((sec) => (
                    <option key={sec.sector} value={sec.sector}>
                      {sec.sector} ({sec.stocksCount} stocks)
                    </option>
                  ))}
                </select>
              </div>

              {/* Time Period Selector */}
              <div>
                <span className="text-xs font-mono text-muted-foreground uppercase block font-semibold">
                  Time Range
                </span>
                <div className="flex items-center gap-1 mt-0.5 rounded-lg border border-border bg-surface-1 p-0.5">
                  {(["1d", "5d", "1mo"] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => {
                        setPeriod(p);
                        loadTimeseries(activeChartSector, p);
                      }}
                      className={`px-2 py-1 rounded text-xs font-mono font-bold transition-all ${
                        period === p
                          ? "bg-accent text-background shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {p.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Display Mode Switcher (Standardized Z-Score vs % Return vs Stock Prices) */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-border bg-surface-1 p-1">
                <button
                  type="button"
                  onClick={() => setTimeseriesMode("standardized")}
                  className={`rounded-md px-3 py-1 text-xs font-mono font-bold transition-all ${
                    timeseriesMode === "standardized"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  title="Standardized Price Z-Score (Mean=0, Std=1) matching plot_stocks"
                >
                  σ Standardized Price
                </button>
                <button
                  type="button"
                  onClick={() => setTimeseriesMode("percent")}
                  className={`rounded-md px-2.5 py-1 text-xs font-mono font-bold transition-all ${
                    timeseriesMode === "percent"
                      ? "bg-accent text-background shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  % Return
                </button>
                <button
                  type="button"
                  onClick={() => setTimeseriesMode("price")}
                  className={`rounded-md px-2.5 py-1 text-xs font-mono font-bold transition-all ${
                    timeseriesMode === "price"
                      ? "bg-accent text-background shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  ₹ Prices
                </button>
              </div>

              {/* Chart Engine Switcher: Plotly Native vs Canvas SVG */}
              <div className="flex items-center gap-1 rounded-lg border border-border bg-surface-1 p-1">
                <button
                  type="button"
                  onClick={() => setChartEngine("plotly")}
                  className={`rounded px-2.5 py-1 text-xs font-mono font-bold transition-all flex items-center gap-1.5 ${
                    chartEngine === "plotly"
                      ? "bg-blue-600 text-white shadow-xs font-extrabold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  title="Native Plotly.js chart engine (Matching Django plot_stocks exactly)"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Plotly Engine (Django)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartEngine("recharts")}
                  className={`rounded px-2.5 py-1 text-xs font-mono font-semibold transition-all ${
                    chartEngine === "recharts"
                      ? "bg-accent text-background shadow-xs font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  title="Alternative Canvas SVG renderer"
                >
                  Canvas SVG
                </button>
              </div>

              {/* Theme Toggle (Plotly Soft Light vs Terminal Dark) */}
              <div className="flex items-center gap-1 rounded-lg border border-border bg-surface-1 p-1">
                <button
                  type="button"
                  onClick={() => setPlotlyTheme("plotly_light")}
                  className={`rounded px-2 py-1 text-xs font-mono font-semibold transition-all ${
                    plotlyTheme === "plotly_light"
                      ? "bg-white text-slate-900 shadow-xs border border-slate-300"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  title="Plotly Signature Light Theme (Matching Django plot_stocks)"
                >
                  Plotly Light
                </button>
                <button
                  type="button"
                  onClick={() => setPlotlyTheme("terminal_dark")}
                  className={`rounded px-2 py-1 text-xs font-mono font-semibold transition-all ${
                    plotlyTheme === "terminal_dark"
                      ? "bg-slate-800 text-cyan-300 shadow-xs border border-slate-700"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Dark
                </button>
              </div>
            </div>
          </div>

          {/* MAIN PLOTLY CHART OR FALLBACK CANVAS */}
          {chartEngine === "plotly" ? (
            <PlotlyStandardizedSectorChart
              tsData={tsData}
              loading={tsLoading}
              sectorName={activeChartSector}
              period={period}
              mode={timeseriesMode}
              theme={plotlyTheme}
              onRefresh={() => loadTimeseries(activeChartSector, period)}
            />
          ) : (
            <div
              id="standardized-sector-chart"
              className={`rounded-2xl border transition-all p-5 sm:p-6 shadow-xl ${
                plotlyTheme === "plotly_light"
                  ? "bg-white border-slate-200 text-slate-800 shadow-slate-200/50"
                  : "bg-card border-border text-foreground"
              }`}
            >
              {/* Chart Title & Top-Right Tools */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-200/60 dark:border-border/60">
                <div>
                  <h3 className={`text-base sm:text-lg font-bold tracking-tight ${
                  plotlyTheme === "plotly_light" ? "text-slate-800 font-sans" : "text-foreground"
                }`}>
                  Standardized Stock Prices by Sector
                </h3>
                <p className={`text-xs mt-0.5 ${
                  plotlyTheme === "plotly_light" ? "text-slate-500 font-sans" : "text-muted-foreground"
                }`}>
                  Normalized intraday standard deviation trajectories for {activeChartSector}
                </p>
              </div>

              {/* Plotly Toolbar Icons */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    if (!tsData) return;
                    const next: Record<string, boolean> = {};
                    tsData.series.forEach((s) => (next[s.symbol] = true));
                    setSelectedTraces(next);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-mono font-semibold border transition-all ${
                    plotlyTheme === "plotly_light"
                      ? "bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700"
                      : "bg-surface-2 hover:bg-surface-3 border-border text-muted-foreground"
                  }`}
                  title="Show all stocks"
                >
                  All
                </button>
                <button
                  onClick={() => {
                    if (!tsData) return;
                    const next: Record<string, boolean> = {};
                    const idxSym = tsData.indexSymbol || tsData.series[0]?.symbol;
                    tsData.series.forEach((s) => (next[s.symbol] = s.symbol === idxSym));
                    setSelectedTraces(next);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-mono font-semibold border transition-all ${
                    plotlyTheme === "plotly_light"
                      ? "bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700"
                      : "bg-surface-2 hover:bg-surface-3 border-border text-muted-foreground"
                  }`}
                  title="Isolate index benchmark"
                >
                  Index Only
                </button>
              </div>
            </div>

            {/* Grid Layout: Chart on Left, Vertical Legend on Right */}
            <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Chart Area (9 Cols) */}
              <div className="lg:col-span-9">
                <div
                  className={`rounded-xl border p-3 sm:p-4 transition-all min-h-[440px] relative ${
                    plotlyTheme === "plotly_light"
                      ? "bg-[#ebf2f8] border-slate-200 shadow-inner"
                      : "bg-[#0b1120] border-border"
                  }`}
                >
                  {tsLoading ? (
                    <div className="flex h-96 w-full flex-col items-center justify-center space-y-2 text-xs text-muted-foreground">
                      <RefreshCw className="h-6 w-6 animate-spin text-indigo-500" />
                      <span>Computing standardized Z-scores for {activeChartSector}…</span>
                    </div>
                  ) : timeseriesChartData.length === 0 ? (
                    <div className="flex h-96 w-full items-center justify-center text-xs text-muted-foreground font-mono">
                      No time-series data available for this sector range.
                    </div>
                  ) : (
                    <div className="h-[430px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={timeseriesChartData}
                          margin={{ top: 15, right: 15, left: 10, bottom: 25 }}
                        >
                          <CartesianGrid
                            stroke={plotlyTheme === "plotly_light" ? "#ffffff" : "#1e293b"}
                            strokeWidth={plotlyTheme === "plotly_light" ? 1.5 : 1}
                            vertical={true}
                            horizontal={true}
                          />
                          <XAxis
                            dataKey="time"
                            stroke={plotlyTheme === "plotly_light" ? "#64748b" : "#94a3b8"}
                            fontSize={11}
                            tickLine={false}
                            label={{
                              value: "Date",
                              position: "insideBottom",
                              offset: -15,
                              style: {
                                fill: plotlyTheme === "plotly_light" ? "#475569" : "#94a3b8",
                                fontSize: 12,
                                fontWeight: 500,
                                fontFamily: "sans-serif",
                              },
                            }}
                          />
                          <YAxis
                            domain={timeseriesMode === "standardized" ? [-2.5, 3.5] : ["auto", "auto"]}
                            stroke={plotlyTheme === "plotly_light" ? "#64748b" : "#94a3b8"}
                            fontSize={11}
                            tickLine={false}
                            label={{
                              value:
                                timeseriesMode === "standardized"
                                  ? "Standardized Price"
                                  : timeseriesMode === "price"
                                  ? "Price (₹)"
                                  : "% Return",
                              angle: -90,
                              position: "insideLeft",
                              offset: -5,
                              style: {
                                fill: plotlyTheme === "plotly_light" ? "#475569" : "#94a3b8",
                                fontSize: 12,
                                fontWeight: 500,
                                fontFamily: "sans-serif",
                              },
                            }}
                            tickFormatter={(v) =>
                              timeseriesMode === "standardized"
                                ? `${Number(v).toFixed(0)}`
                                : timeseriesMode === "price"
                                ? `₹${Number(v).toFixed(0)}`
                                : `${Number(v).toFixed(1)}%`
                            }
                          />
                          <Tooltip
                            content={({ active, payload, label }) => {
                              if (!active || !payload || !payload.length) return null;
                              const sortedPayload = [...payload].sort(
                                (a, b) => (Number(b.value) || 0) - (Number(a.value) || 0)
                              );

                              return (
                                <div className="rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md font-mono min-w-[250px] z-50">
                                  <div className="flex items-center justify-between border-b border-white/10 pb-1.5 mb-2 text-xs font-bold text-white">
                                    <span className="flex items-center gap-1.5 text-cyan-400">
                                      <Clock className="h-3.5 w-3.5" />
                                      {label}
                                    </span>
                                    <span className="text-[10px] text-slate-400 uppercase font-sans">
                                      {timeseriesMode === "standardized"
                                        ? "Z-Score (σ)"
                                        : timeseriesMode === "price"
                                        ? "Price (₹)"
                                        : "% Return"}
                                    </span>
                                  </div>

                                  <div className="space-y-1.5 max-h-72 overflow-y-auto terminal-scroll pr-1">
                                    {sortedPayload.map((entry: any) => {
                                      const sym = entry.dataKey;
                                      const s = tsData?.series.find((x) => x.symbol === sym);
                                      const rawPrice = entry.payload?.[`${sym}_raw`];
                                      const val = Number(entry.value);

                                      return (
                                        <div
                                          key={sym}
                                          className="flex items-center justify-between text-xs py-0.5 hover:bg-white/5 rounded px-1.5 transition-colors"
                                        >
                                          <div className="flex items-center gap-1.5 min-w-0 pr-2">
                                            <span
                                              className="h-2 w-2 rounded-full shrink-0"
                                              style={{ backgroundColor: s?.color || "#38bdf8" }}
                                            />
                                            <span
                                              className="font-bold truncate max-w-[130px]"
                                              style={{ color: s?.color }}
                                            >
                                              {s?.legendName || sym}
                                            </span>
                                          </div>

                                          <div className="text-right shrink-0 flex items-center gap-2">
                                            {rawPrice !== undefined && rawPrice > 0 && (
                                              <span className="text-white font-bold text-[11px]">
                                                ₹{formatNumber(rawPrice, 1)}
                                              </span>
                                            )}
                                            <span
                                              className={`text-[11px] font-bold ${
                                                val >= 0 ? "text-emerald-400" : "text-rose-400"
                                              }`}
                                            >
                                              {val >= 0 ? "+" : ""}
                                              {formatNumber(val, 2)}
                                              {timeseriesMode === "standardized" ? "σ" : "%"}
                                            </span>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            }}
                          />
                          {timeseriesMode !== "price" && (
                            <ReferenceLine
                              y={0}
                              stroke={plotlyTheme === "plotly_light" ? "#94a3b8" : "#64748b"}
                              strokeWidth={1.5}
                              strokeDasharray="3 3"
                            />
                          )}
                          {tsData?.series.map((s) => {
                            if (!selectedTraces[s.symbol]) return null;
                            const isHovered = hoveredSymbol === s.symbol;
                            return (
                              <Line
                                key={s.symbol}
                                type="monotone"
                                dataKey={s.symbol}
                                stroke={s.color}
                                strokeWidth={isHovered ? 4 : 2}
                                dot={false}
                                name={s.legendName || s.symbol}
                                isAnimationActive={false}
                              />
                            );
                          })}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Vertical Legend Stack (3 Cols) matching Plotly Screenshot */}
              <div className="lg:col-span-3 space-y-3">
                <div
                  className={`rounded-xl border p-4 shadow-sm ${
                    plotlyTheme === "plotly_light"
                      ? "bg-slate-50 border-slate-200"
                      : "bg-surface-1 border-border"
                  }`}
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/70 dark:border-border/70">
                    <span
                      className={`text-xs font-mono font-bold uppercase tracking-wider ${
                        plotlyTheme === "plotly_light" ? "text-slate-700" : "text-foreground"
                      }`}
                    >
                      Sector Legend
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      Click to toggle
                    </span>
                  </div>

                  {/* Legend Items List */}
                  <div className="space-y-1.5 max-h-[410px] overflow-y-auto terminal-scroll pr-1 font-sans">
                    {tsData?.series.map((s) => {
                      const isSelected = !!selectedTraces[s.symbol];
                      const isHovered = hoveredSymbol === s.symbol;
                      const displayName = s.legendName || `Bank - ${s.symbol}`;

                      return (
                        <div
                          key={s.symbol}
                          onClick={() => {
                            setSelectedTraces((prev) => ({
                              ...prev,
                              [s.symbol]: !prev[s.symbol],
                            }));
                          }}
                          onDoubleClick={() => {
                            const next: Record<string, boolean> = {};
                            tsData.series.forEach((x) => (next[x.symbol] = x.symbol === s.symbol));
                            setSelectedTraces(next);
                          }}
                          onMouseEnter={() => setHoveredSymbol(s.symbol)}
                          onMouseLeave={() => setHoveredSymbol(null)}
                          className={`flex items-center justify-between p-1.5 rounded-lg cursor-pointer transition-all ${
                            isHovered
                              ? plotlyTheme === "plotly_light"
                                ? "bg-slate-200/80 shadow-xs"
                                : "bg-white/10"
                              : "hover:bg-slate-100 dark:hover:bg-surface-2/60"
                          } ${!isSelected ? "opacity-35 line-through" : "opacity-100"}`}
                          title="Click to toggle, Double-click to isolate"
                        >
                          <div className="flex items-center gap-2 min-w-0 pr-1">
                            {/* Line Swatch matching screenshot */}
                            <span
                              className="h-1 w-5 rounded-full shrink-0"
                              style={{ backgroundColor: s.color }}
                            />
                            <span
                              className={`text-xs font-medium truncate ${
                                plotlyTheme === "plotly_light"
                                  ? "text-slate-800"
                                  : "text-foreground"
                              }`}
                            >
                              {displayName}
                            </span>
                          </div>

                          {/* Quick return pill */}
                          <span
                            className={`text-[10px] font-mono font-bold shrink-0 ${
                              s.currentReturn >= 0 ? "text-emerald-500" : "text-rose-500"
                            }`}
                          >
                            {s.currentReturn >= 0 ? "+" : ""}
                            {formatNumber(s.currentReturn, 1)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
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

      {/* VIEW: RELATIVE ROTATION GRAPH (RRG) QUADRANTS */}
      {viewMode === "rrg" && (
        <SectorRrgQuadrant
          onSelectSector={(sec) => {
            setSelectedSector(sec);
          }}
        />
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

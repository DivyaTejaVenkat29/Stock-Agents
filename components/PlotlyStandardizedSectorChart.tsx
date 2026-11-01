"use client";

import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  CheckSquare,
  Square,
  RefreshCw,
  ZoomIn,
  RotateCcw,
  Download,
  Sparkles,
  Layers,
  Table,
  TrendingUp,
  TrendingDown,
  BarChart2,
  FileSpreadsheet,
  Image,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { SectorTimeseriesResponse, SectorTimeseriesItem } from "@/lib/types";

interface PlotlyStandardizedSectorChartProps {
  tsData: SectorTimeseriesResponse | null;
  loading: boolean;
  sectorName: string;
  period: string;
  mode: "standardized" | "percent" | "price";
  theme: "plotly_light" | "terminal_dark";
  onRefresh?: () => void;
}

export default function PlotlyStandardizedSectorChart({
  tsData,
  loading,
  sectorName,
  period,
  mode,
  theme,
  onRefresh,
}: PlotlyStandardizedSectorChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [plotlyLoaded, setPlotlyLoaded] = useState<boolean>(false);
  const [plotlyInstance, setPlotlyInstance] = useState<any>(null);
  const [traceVisibility, setTraceVisibility] = useState<Record<string, boolean>>({});
  const [showStatsTable, setShowStatsTable] = useState<boolean>(true);

  // Initialize all trace visibilities when tsData changes
  useEffect(() => {
    if (!tsData?.series?.length) return;
    const initial: Record<string, boolean> = {};
    tsData.series.forEach((s) => {
      initial[s.symbol] = true;
    });
    setTraceVisibility(initial);
  }, [tsData]);

  // Load Plotly.js safely in the browser
  useEffect(() => {
    let isCancelled = false;

    // Check if Plotly is already loaded on window
    if (typeof window !== "undefined" && (window as any).Plotly) {
      setPlotlyInstance((window as any).Plotly);
      setPlotlyLoaded(true);
      return;
    }

    // Dynamic import of plotly.js-dist-min
    import("plotly.js-dist-min")
      .then((mod) => {
        if (!isCancelled) {
          const P = mod.default || mod;
          (window as any).Plotly = P;
          setPlotlyInstance(P);
          setPlotlyLoaded(true);
        }
      })
      .catch((err) => {
        console.warn("Failed dynamic import of plotly.js-dist-min, injecting CDN fallback:", err);
        if (typeof document !== "undefined") {
          const script = document.createElement("script");
          script.src = "https://cdn.plot.ly/plotly-2.35.2.min.js";
          script.async = true;
          script.onload = () => {
            if (!isCancelled && (window as any).Plotly) {
              setPlotlyInstance((window as any).Plotly);
              setPlotlyLoaded(true);
            }
          };
          document.body.appendChild(script);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, []);

  // Render or update the Plotly chart
  const renderPlotlyChart = useCallback(() => {
    if (!plotlyInstance || !chartContainerRef.current || !tsData || !tsData.series?.length) {
      return;
    }

    const isLight = theme === "plotly_light";
    const xValues = (tsData.isoDates && tsData.isoDates.length > 0) ? tsData.isoDates : tsData.timestamps;

    // Build traces exactly matching Django plot_stocks()
    const traces = tsData.series.map((s, index) => {
      const isVisible = traceVisibility[s.symbol] !== false;
      const yValues =
        mode === "standardized"
          ? s.stdData || []
          : mode === "price"
          ? s.rawPrices || []
          : s.data || [];

      const rawTexts = (s.rawPrices || []).map((p) => `₹${Number(p).toFixed(2)}`);
      const traceName = s.legendName || `${sectorName.split(" ")[0]} - ${s.symbol}`;

      return {
        x: xValues,
        y: yValues,
        type: "scatter",
        mode: "lines",
        name: traceName,
        visible: isVisible ? true : ("legendonly" as any),
        line: {
          color: s.color,
          width: 2,
        },
        hoverinfo: "text",
        text: rawTexts,
        hovertemplate:
          mode === "standardized"
            ? `<b>%{data.name}</b><br>Z-Score: <b>%{y:.2f}σ</b><br>Price: %{text}<extra></extra>`
            : mode === "price"
            ? `<b>%{data.name}</b><br>Price: <b>₹%{y:.2f}</b><extra></extra>`
            : `<b>%{data.name}</b><br>Return: <b>%{y:.2f}%</b><br>Price: %{text}<extra></extra>`,
      };
    });

    const yAxisTitle =
      mode === "standardized"
        ? "Standardized Price"
        : mode === "price"
        ? "Stock Price (₹)"
        : "Cumulative Return (%)";

    // Layout matching the user's Django Plotly screenshot exactly
    const layout = {
      title: {
        text: "Standardized Stock Prices by Sector",
        font: {
          family: "Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          size: 18,
          color: isLight ? "#1f2937" : "#f1f5f9",
          weight: 600,
        },
        x: 0.02,
        y: 0.98,
        xanchor: "left",
        yanchor: "top",
      },
      xaxis: {
        title: {
          text: "Date",
          font: {
            family: "Inter, system-ui, sans-serif",
            size: 13,
            color: isLight ? "#4b5563" : "#94a3b8",
            weight: 500,
          },
          standoff: 12,
        },
        gridcolor: isLight ? "#ffffff" : "#1e293b",
        gridwidth: 1.5,
        zerolinecolor: isLight ? "#ffffff" : "#334155",
        zerolinewidth: 1.5,
        showline: true,
        linecolor: isLight ? "#cbd5e1" : "#334155",
        tickfont: {
          family: "Inter, system-ui, sans-serif",
          size: 11,
          color: isLight ? "#4b5563" : "#94a3b8",
        },
      },
      yaxis: {
        title: {
          text: yAxisTitle,
          font: {
            family: "Inter, system-ui, sans-serif",
            size: 13,
            color: isLight ? "#4b5563" : "#94a3b8",
            weight: 500,
          },
          standoff: 10,
        },
        gridcolor: isLight ? "#ffffff" : "#1e293b",
        gridwidth: 1.5,
        zerolinecolor: isLight ? "#ffffff" : "#334155",
        zerolinewidth: 1.5,
        showline: true,
        linecolor: isLight ? "#cbd5e1" : "#334155",
        tickfont: {
          family: "monospace, sans-serif",
          size: 11,
          color: isLight ? "#4b5563" : "#94a3b8",
        },
        dtick: mode === "standardized" ? 1 : undefined,
      },
      // Distinctive signature Plotly theme canvas background #ebf2f8
      plot_bgcolor: isLight ? "#ebf2f8" : "#080e1a",
      paper_bgcolor: isLight ? "#ffffff" : "#0d1527",
      hovermode: "x unified",
      hoverlabel: {
        bgcolor: isLight ? "#ffffff" : "#020617",
        font: {
          family: "monospace, sans-serif",
          size: 11,
          color: isLight ? "#0f172a" : "#f8fafc",
        },
        bordercolor: isLight ? "#cbd5e1" : "#334155",
      },
      legend: {
        x: 1.01,
        y: 1,
        xanchor: "left",
        yanchor: "top",
        font: {
          family: "Inter, system-ui, sans-serif",
          size: 12,
          color: isLight ? "#1e293b" : "#e2e8f0",
        },
        bgcolor: isLight ? "rgba(255, 255, 255, 0.9)" : "rgba(13, 21, 39, 0.9)",
        bordercolor: isLight ? "#e2e8f0" : "#1e293b",
        borderwidth: 1,
      },
      margin: {
        l: 55,
        r: 180,
        t: 50,
        b: 50,
      },
      autosize: true,
    };

    const config = {
      responsive: true,
      displayModeBar: true,
      modeBarButtonsToRemove: [
        "sendDataToCloud",
        "lasso2d",
        "select2d",
      ],
      displaylogo: false,
    };

    plotlyInstance.newPlot(chartContainerRef.current, traces, layout, config);
  }, [plotlyInstance, tsData, traceVisibility, mode, theme, sectorName]);

  // Trigger chart re-render whenever dependencies change
  useEffect(() => {
    if (plotlyLoaded && chartContainerRef.current && tsData?.series?.length) {
      renderPlotlyChart();
    }
  }, [plotlyLoaded, renderPlotlyChart, tsData, traceVisibility, mode, theme]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      if (plotlyInstance && chartContainerRef.current) {
        plotlyInstance.Plots.resize(chartContainerRef.current);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [plotlyInstance]);

  // Toggle individual trace
  const handleToggleTrace = (symbol: string) => {
    setTraceVisibility((prev) => {
      const updated = { ...prev, [symbol]: !prev[symbol] };
      return updated;
    });
  };

  // Select all stocks
  const handleSelectAll = () => {
    if (!tsData?.series) return;
    const allOn: Record<string, boolean> = {};
    tsData.series.forEach((s) => {
      allOn[s.symbol] = true;
    });
    setTraceVisibility(allOn);
  };

  // Deselect all
  const handleDeselectAll = () => {
    if (!tsData?.series) return;
    const allOff: Record<string, boolean> = {};
    tsData.series.forEach((s) => {
      allOff[s.symbol] = false;
    });
    setTraceVisibility(allOff);
  };

  // Isolate benchmark index
  const handleIsolateIndex = () => {
    if (!tsData?.series) return;
    const updated: Record<string, boolean> = {};
    tsData.series.forEach((s) => {
      updated[s.symbol] = s.symbol.startsWith("^");
    });
    setTraceVisibility(updated);
  };

  // Select top 5
  const handleSelectTop5 = () => {
    if (!tsData?.series) return;
    const updated: Record<string, boolean> = {};
    tsData.series.forEach((s, idx) => {
      updated[s.symbol] = idx < 5;
    });
    setTraceVisibility(updated);
  };

  // Export high-res PNG image
  const handleDownloadImage = () => {
    if (plotlyInstance && chartContainerRef.current) {
      plotlyInstance.downloadImage(chartContainerRef.current, {
        format: "png",
        width: 1400,
        height: 700,
        filename: `${sectorName.replace(/\s+/g, "_")}_standardized_prices`,
      });
    }
  };

  // Export time-series CSV
  const handleExportCSV = () => {
    if (!tsData?.series?.length || !tsData.timestamps?.length) return;

    const headers = ["Timestamp", "ISO_Date"];
    tsData.series.forEach((s) => {
      headers.push(`${s.symbol}_Price`, `${s.symbol}_ZScore`, `${s.symbol}_PctReturn`);
    });

    const rows = tsData.timestamps.map((t, idx) => {
      const row = [t, tsData.isoDates?.[idx] || t];
      tsData.series.forEach((s) => {
        row.push(
          String(s.rawPrices?.[idx] ?? ""),
          String(s.stdData?.[idx] ?? ""),
          String(s.data?.[idx] ?? "")
        );
      });
      return row.join(",");
    });

    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${sectorName.replace(/\s+/g, "_")}_standardized_data.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Constituent Z-Score Statistics calculations
  const constituentStats = useMemo(() => {
    if (!tsData?.series?.length) return [];

    return tsData.series.map((s) => {
      const stdValues = s.stdData || [];
      const currentZ = stdValues.length > 0 ? stdValues[stdValues.length - 1] : 0;
      const minZ = stdValues.length > 0 ? Math.min(...stdValues) : 0;
      const maxZ = stdValues.length > 0 ? Math.max(...stdValues) : 0;

      let regime: "extreme_overbought" | "mild_overbought" | "neutral" | "mild_oversold" | "extreme_oversold" = "neutral";
      if (currentZ >= 2.0) regime = "extreme_overbought";
      else if (currentZ >= 1.0) regime = "mild_overbought";
      else if (currentZ <= -2.0) regime = "extreme_oversold";
      else if (currentZ <= -1.0) regime = "mild_oversold";

      return {
        symbol: s.symbol,
        name: s.name || s.symbol,
        color: s.color,
        currentPrice: s.currentPrice,
        currentReturn: s.currentReturn,
        currentZ,
        minZ,
        maxZ,
        regime,
      };
    });
  }, [tsData]);

  const isLight = theme === "plotly_light";

  return (
    <div
      className={`rounded-2xl border transition-all shadow-xl overflow-hidden ${
        isLight
          ? "bg-white border-slate-200 text-slate-800 shadow-slate-200/50"
          : "bg-[#0b1222] border-slate-800 text-foreground shadow-black/40"
      }`}
    >
      {/* Top Header Bar with Mode Info & Controls */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b ${
          isLight ? "bg-slate-50/80 border-slate-200" : "bg-[#070b16] border-slate-800/80"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`p-1.5 rounded-lg border ${
              isLight ? "bg-white border-slate-200 text-blue-600" : "bg-blue-950/40 border-blue-800 text-blue-400"
            }`}
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3
                className={`text-sm sm:text-base font-bold font-sans tracking-tight ${
                  isLight ? "text-slate-900" : "text-white"
                }`}
              >
                Standardized Stock Prices by Sector
              </h3>
              <span className="rounded bg-blue-500/10 border border-blue-500/25 px-2 py-0.5 text-[10px] font-mono font-bold text-blue-500 uppercase tracking-wider">
                Plotly Engine
              </span>
            </div>
            <p className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              Standardized relative Z-score price trajectories for {sectorName} (5-minute session)
            </p>
          </div>
        </div>

        {/* Quick Batch Filter Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleSelectAll}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono font-semibold border transition-all ${
              isLight
                ? "bg-white hover:bg-slate-100 border-slate-300 text-slate-700 shadow-xs"
                : "bg-surface-2 hover:bg-surface-3 border-slate-700 text-slate-200"
            }`}
            title="Enable all stock lines"
          >
            <CheckSquare className="h-3.5 w-3.5 text-blue-500" />
            <span>Select All</span>
          </button>
          <button
            type="button"
            onClick={handleDeselectAll}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono font-semibold border transition-all ${
              isLight
                ? "bg-white hover:bg-slate-100 border-slate-300 text-slate-700 shadow-xs"
                : "bg-surface-2 hover:bg-surface-3 border-slate-700 text-slate-200"
            }`}
            title="Deselect all stock lines"
          >
            <Square className="h-3.5 w-3.5 text-slate-400" />
            <span>Clear</span>
          </button>
          <button
            type="button"
            onClick={handleSelectTop5}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono font-semibold border transition-all ${
              isLight
                ? "bg-white hover:bg-slate-100 border-slate-300 text-slate-700 shadow-xs"
                : "bg-surface-2 hover:bg-surface-3 border-slate-700 text-slate-200"
            }`}
            title="Select Top 5 heavyweights"
          >
            <BarChart2 className="h-3.5 w-3.5 text-amber-500" />
            <span>Top 5</span>
          </button>
          <button
            type="button"
            onClick={handleIsolateIndex}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono font-semibold border transition-all ${
              isLight
                ? "bg-white hover:bg-slate-100 border-slate-300 text-slate-700 shadow-xs"
                : "bg-surface-2 hover:bg-surface-3 border-slate-700 text-slate-200"
            }`}
            title="Isolate benchmark index line"
          >
            <Layers className="h-3.5 w-3.5 text-purple-500" />
            <span>Benchmark</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadImage}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono font-semibold border transition-all ${
              isLight
                ? "bg-white hover:bg-slate-100 border-slate-300 text-slate-700 shadow-xs"
                : "bg-surface-2 hover:bg-surface-3 border-slate-700 text-slate-200"
            }`}
            title="Download high-resolution chart PNG"
          >
            <Image className="h-3.5 w-3.5 text-emerald-500" />
            <span>PNG</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono font-semibold border transition-all ${
              isLight
                ? "bg-white hover:bg-slate-100 border-slate-300 text-slate-700 shadow-xs"
                : "bg-surface-2 hover:bg-surface-3 border-slate-700 text-slate-200"
            }`}
            title="Export full time-series to CSV"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-500" />
            <span>CSV</span>
          </button>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className={`p-1.5 rounded-md border transition-all ${
                isLight
                  ? "bg-white hover:bg-slate-100 border-slate-300 text-slate-700"
                  : "bg-surface-2 hover:bg-surface-3 border-slate-700 text-slate-300"
              }`}
              title="Refresh time-series data"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-blue-500" : ""}`} />
            </button>
          )}
        </div>
      </div>

      {/* Main Interactive Plotly Graph Canvas */}
      <div className="p-4 sm:p-5 relative min-h-[480px]">
        {loading || !plotlyLoaded ? (
          <div className="flex h-[450px] w-full flex-col items-center justify-center space-y-3">
            <RefreshCw className="h-8 w-8 animate-spin text-blue-600" />
            <div className="text-center font-mono">
              <p className={`text-sm font-bold ${isLight ? "text-slate-800" : "text-slate-200"}`}>
                Generating Standardized Sector Chart…
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Fetching 5m candlesticks, computing StandardScaler Z-scores & Plotly layout
              </p>
            </div>
          </div>
        ) : !tsData?.series?.length ? (
          <div className="flex h-[450px] w-full flex-col items-center justify-center space-y-2 text-xs text-muted-foreground font-mono">
            <RotateCcw className="h-6 w-6 text-slate-400" />
            <span>No standardized time-series data available for this range.</span>
          </div>
        ) : (
          <div
            ref={chartContainerRef}
            className="w-full h-[470px] select-none"
            style={{ width: "100%", height: "470px" }}
          />
        )}
      </div>

      {/* Checkboxes Container (matching Django's checkbox-container) */}
      {tsData?.series && tsData.series.length > 0 && (
        <div
          className={`border-t px-5 py-4 ${
            isLight ? "bg-slate-50/70 border-slate-200" : "bg-[#070b16] border-slate-800/80"
          }`}
        >
          <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-dashed border-slate-300 dark:border-slate-800">
            <span
              className={`text-xs font-mono font-bold uppercase tracking-wider ${
                isLight ? "text-slate-700" : "text-slate-300"
              }`}
            >
              Toggle Stocks ({tsData.series.filter((s) => traceVisibility[s.symbol] !== false).length}/{tsData.series.length} Visible)
            </span>
            <span className={`text-[11px] font-sans ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              Click checkboxes below or click items on the chart legend to toggle
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 font-mono">
            {tsData.series.map((s) => {
              const isChecked = traceVisibility[s.symbol] !== false;
              const displayName = s.legendName || `${sectorName.split(" ")[0]} - ${s.symbol}`;

              return (
                <label
                  key={s.symbol}
                  onClick={(e) => {
                    e.preventDefault();
                    handleToggleTrace(s.symbol);
                  }}
                  className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer select-none transition-all ${
                    isChecked
                      ? isLight
                        ? "bg-white border-slate-300 shadow-xs hover:border-blue-400"
                        : "bg-surface-2/80 border-slate-700 hover:border-slate-600 text-white"
                      : isLight
                      ? "bg-slate-100/70 border-slate-200 text-slate-400 opacity-60 line-through"
                      : "bg-surface-1/40 border-slate-800 text-slate-500 opacity-50 line-through"
                  }`}
                  title={`${displayName} - Click to toggle line`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    readOnly
                    className="sr-only"
                  />
                  {isChecked ? (
                    <CheckSquare className="h-4 w-4 shrink-0 text-blue-600" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="truncate font-medium text-[11px]">{displayName}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Constituent Z-Score Statistics & Mean Reversion Ranking Table */}
      {constituentStats.length > 0 && (
        <div
          className={`border-t ${
            isLight ? "bg-white border-slate-200" : "bg-[#0b1222] border-slate-800"
          }`}
        >
          <div
            className={`flex items-center justify-between px-5 py-3 cursor-pointer select-none ${
              isLight ? "hover:bg-slate-50" : "hover:bg-surface-2/50"
            }`}
            onClick={() => setShowStatsTable(!showStatsTable)}
          >
            <div className="flex items-center gap-2">
              <Table className="h-4 w-4 text-blue-500" />
              <span className={`text-xs font-mono font-bold uppercase tracking-wider ${isLight ? "text-slate-800" : "text-slate-200"}`}>
                Constituent Z-Score & Statistical Valuation Radar ({constituentStats.length} Stocks)
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
              <span>{showStatsTable ? "Collapse Table" : "Expand Table"}</span>
              {showStatsTable ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </div>
          </div>

          {showStatsTable && (
            <div className="overflow-x-auto terminal-scroll px-5 pb-5">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className={`border-b ${isLight ? "border-slate-200 text-slate-500" : "border-slate-800 text-slate-400"}`}>
                    <th className="py-2.5 px-3 font-semibold">Stock</th>
                    <th className="py-2.5 px-3 font-semibold">Price (₹)</th>
                    <th className="py-2.5 px-3 font-semibold">Period Return</th>
                    <th className="py-2.5 px-3 font-semibold">Current Z-Score</th>
                    <th className="py-2.5 px-3 font-semibold">Min / Max Z</th>
                    <th className="py-2.5 px-3 font-semibold">Statistical Regime</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? "divide-slate-100" : "divide-slate-800/60"}`}>
                  {constituentStats.map((st) => (
                    <tr
                      key={st.symbol}
                      className={`transition-colors ${
                        isLight ? "hover:bg-slate-50/80" : "hover:bg-surface-2/40"
                      }`}
                    >
                      <td className="py-2.5 px-3 font-bold flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: st.color }} />
                        <span className={isLight ? "text-slate-900" : "text-white"}>{st.symbol}</span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold">
                        ₹{st.currentPrice?.toLocaleString() ?? "N/A"}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">
                        <span className={st.currentReturn >= 0 ? "text-emerald-500" : "text-rose-500"}>
                          {st.currentReturn >= 0 ? "+" : ""}{st.currentReturn.toFixed(2)}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-extrabold">
                        <span className={st.currentZ >= 1.0 ? "text-rose-500" : st.currentZ <= -1.0 ? "text-blue-500" : isLight ? "text-slate-700" : "text-slate-300"}>
                          {st.currentZ >= 0 ? "+" : ""}{st.currentZ.toFixed(2)}σ
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground text-[11px]">
                        [{st.minZ.toFixed(2)}σ , {st.maxZ.toFixed(2)}σ]
                      </td>
                      <td className="py-2.5 px-3">
                        {st.regime === "extreme_overbought" && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                            Extreme Overbought (&gt;+2.0σ)
                          </span>
                        )}
                        {st.regime === "mild_overbought" && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                            Mild Stretch (+1.0σ to +2.0σ)
                          </span>
                        )}
                        {st.regime === "neutral" && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            Mean Anchored (-1.0σ to +1.0σ)
                          </span>
                        )}
                        {st.regime === "mild_oversold" && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                            Mild Discount (-2.0σ to -1.0σ)
                          </span>
                        )}
                        {st.regime === "extreme_oversold" && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                            Extreme Deep Value (&lt;-2.0σ)
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

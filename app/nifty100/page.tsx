"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Target, Search, ArrowUpRight, ArrowLeft, Filter, Sparkles, LineChart, HelpCircle, Activity, CandlestickChart } from "lucide-react";
import AppShell from "@/components/AppShell";
import PageFilterBar from "@/components/filters/PageFilterBar";
import FilterPillGroup from "@/components/filters/FilterPillGroup";
import AnalystRationaleModal from "@/components/AnalystRationaleModal";
import NiftyStockChartModal from "@/components/NiftyStockChartModal";
import { fetchNifty100Targets } from "@/lib/api";
import { formatPercent, formatStockPrice } from "@/lib/format";
import type { Nifty100TargetItem } from "@/lib/types";

const SECTORS = [
  "All",
  "Energy",
  "Technology",
  "Financial Services",
  "Consumer Cyclical",
  "Consumer Defensive",
  "Healthcare",
  "Basic Materials",
  "Communication Services",
  "Industrials",
];

export default function Nifty100TargetsPage() {
  const router = useRouter();
  const [items, setItems] = useState<Nifty100TargetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedSector, setSelectedSector] = useState("All");
  const [upsideFilter, setUpsideFilter] = useState<"all" | "high" | "moderate" | "low">("all");
  
  const [selectedItem, setSelectedItem] = useState<Nifty100TargetItem | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [chartItem, setChartItem] = useState<Nifty100TargetItem | null>(null);
  const [chartModalOpen, setChartModalOpen] = useState(false);

  useEffect(() => {
    fetchNifty100Targets()
      .then((data) => {
        setItems(data);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchSearch =
        item.symbol.toLowerCase().includes(search.toLowerCase()) ||
        item.name.toLowerCase().includes(search.toLowerCase());
      const matchSector = selectedSector === "All" || item.sector === selectedSector;

      let matchUpside = true;
      if (upsideFilter === "high") matchUpside = item.targetUpsidePercent >= 20;
      if (upsideFilter === "moderate")
        matchUpside = item.targetUpsidePercent >= 10 && item.targetUpsidePercent < 20;
      if (upsideFilter === "low") matchUpside = item.targetUpsidePercent < 10;

      return matchSearch && matchSector && matchUpside;
    });
  }, [items, search, selectedSector, upsideFilter]);

  const handleAnalyzeForecast = (symbol: string) => {
    router.push(`/?symbol=${encodeURIComponent(symbol)}`);
  };

  return (
    <AppShell
      symbol="RELIANCE.NS"
      onSearch={(sym) => router.push(`/?symbol=${encodeURIComponent(sym)}`)}
    >
      <div className="space-y-4">
        {/* Page Title Strip */}
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-foreground flex items-center gap-2">
              <Target className="h-5 w-5 text-rev" />
              <span>Nifty 100 Analyst Target Consensus Hub</span>
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live Wall Street & Dalal Street institutional price targets, upside calculations, and rating rationales
            </p>
          </div>
          <div className="text-xs font-mono text-muted-foreground">
            <span>{items.length} Tracked Bluechips</span>
          </div>
        </div>
        {/* Page-Specific Filter Bar */}
        <PageFilterBar
          title="Nifty 100 Filters"
          badgeCount={filteredItems.length}
          badgeLabel={`of ${items.length} stocks`}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search ticker or name (e.g. RELIANCE, TCS, INFY)…"
          hasActiveFilters={Boolean(search || selectedSector !== "All" || upsideFilter !== "all")}
          onResetFilters={() => {
            setSearch("");
            setSelectedSector("All");
            setUpsideFilter("all");
          }}
        >
          {/* Upside Filter Pills */}
          <FilterPillGroup
            options={[
              { id: "all", label: "All Targets" },
              { id: "high", label: "Upside >20%" },
              { id: "moderate", label: "10% - 20%" },
              { id: "low", label: "<10%" },
            ]}
            selectedId={upsideFilter}
            onChange={(val) => setUpsideFilter(val as any)}
          />

          {/* Sector Filter Dropdown */}
          <select
            value={selectedSector}
            onChange={(e) => setSelectedSector(e.target.value)}
            aria-label="Filter by Sector"
            className="h-8 rounded-lg border border-border bg-surface-2/80 px-2.5 text-xs font-medium text-foreground focus:border-rev focus:outline-none cursor-pointer"
          >
            {SECTORS.map((sec) => (
              <option key={sec} value={sec} className="bg-surface-1 text-foreground">
                {sec === "All" ? "All Sectors" : sec}
              </option>
            ))}
          </select>
        </PageFilterBar>

        {/* Nifty 100 Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-48 rounded-lg border border-line bg-surface-1 p-4 animate-pulse" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-lg border border-line bg-surface-1 p-8 text-center text-muted">
            No Nifty 100 stocks found matching your search and filter criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredItems.map((item) => {
              const currency = item.currency || "INR";
              const upside = item.targetUpsidePercent;
              return (
                <div
                  key={item.symbol}
                  className="rounded-lg border border-line bg-surface-1 p-4 flex flex-col justify-between hover:border-rev/50 transition-colors shadow-sm"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-base font-bold text-foreground">{item.symbol}</span>
                          <span className="rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">
                            {item.sector}
                          </span>
                        </div>
                        <h3 className="text-xs text-secondary truncate max-w-[200px]">{item.name}</h3>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold border ${
                          item.recommendationKey.includes("BUY")
                            ? "bg-up/10 border-up/30 text-up"
                            : item.recommendationKey === "HOLD"
                            ? "bg-amber-400/10 border-amber-400/30 text-amber-400"
                            : "bg-down/10 border-down/30 text-down"
                        }`}
                      >
                        {item.recommendationKey}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-xs">
                      <div className="rounded bg-surface-2/60 p-2 border border-line/50">
                        <div className="text-[10px] text-muted font-sans uppercase">Current Price</div>
                        <div className="font-bold text-foreground mt-0.5">
                          {formatStockPrice(item.lastPrice, currency)}
                        </div>
                      </div>

                      <div className="rounded bg-rev/5 p-2 border border-rev/30">
                        <div className="text-[10px] text-rev font-sans uppercase font-semibold">Analyst Target</div>
                        <div className="font-bold text-rev mt-0.5 flex items-center justify-between">
                          <span>{formatStockPrice(item.targetMeanPrice, currency)}</span>
                          <span className="text-[11px] text-up font-semibold flex items-center">
                            <ArrowUpRight className="h-3.5 w-3.5" />
                            {formatPercent(upside, 1)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Target Range Bar */}
                    <div className="space-y-1 font-mono text-[11px] pt-1">
                      <div className="flex justify-between text-muted">
                        <span>Low: {formatStockPrice(item.targetLowPrice, currency)}</span>
                        <span>High: {formatStockPrice(item.targetHighPrice, currency)}</span>
                      </div>
                      <div className="relative h-1.5 w-full rounded-full bg-surface-2 overflow-hidden border border-line/60">
                        <div className="absolute inset-y-0 left-[20%] right-[20%] bg-gradient-to-r from-rev to-up rounded-full" />
                      </div>
                    </div>
                  </div>

                  {/* Card Action Buttons */}
                  <div className="mt-4 flex flex-wrap items-center gap-1.5 pt-3 border-t border-line/60">
                    <button
                      type="button"
                      onClick={() => {
                        setChartItem(item);
                        setChartModalOpen(true);
                      }}
                      className="flex items-center justify-center gap-1 rounded-md border border-rev/40 bg-rev/10 px-2.5 py-1.5 text-xs font-semibold text-rev hover:bg-rev/20 transition-colors"
                      title="Open interactive real-time multi-timeframe chart"
                    >
                      <CandlestickChart className="h-3.5 w-3.5" />
                      <span>Chart</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedItem(item);
                        setModalOpen(true);
                      }}
                      className="flex-1 flex items-center justify-center gap-1 rounded-md border border-line bg-surface-2 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-2/80 transition-colors truncate"
                    >
                      <HelpCircle className="h-3.5 w-3.5 text-accent shrink-0" />
                      <span className="truncate">Why & Target</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAnalyzeForecast(item.symbol)}
                      className="flex items-center gap-1 rounded-md bg-rev px-3 py-1.5 text-xs font-bold text-background hover:bg-rev/90 transition-colors shadow-xs"
                      title="Open full ML forecast and financials"
                    >
                      <LineChart className="h-3.5 w-3.5" />
                      <span>Forecast</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Analyst Rationale Deep-Dive Modal */}
      <AnalystRationaleModal
        item={selectedItem}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onAnalyzeForecast={handleAnalyzeForecast}
      />

      {/* Live Real-Time Multi-Timeframe Stock Chart Modal */}
      <NiftyStockChartModal
        symbol={chartItem?.symbol ?? null}
        name={chartItem?.name}
        isOpen={chartModalOpen}
        onClose={() => setChartModalOpen(false)}
        onForecastClick={handleAnalyzeForecast}
      />
    </AppShell>
  );
}

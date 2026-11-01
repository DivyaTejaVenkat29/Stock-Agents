"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Calendar,
  ChevronDown,
  Filter,
  Layers,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  TrendingUp,
} from "lucide-react";
import IpoCard from "./IpoCard";
import IpoCalendar from "./IpoCalendar";
import IpoModelCalibrationCard from "./IpoModelCalibrationCard";
import AppShell from "@/components/AppShell";
import PageFilterBar from "@/components/filters/PageFilterBar";
import FilterPillGroup from "@/components/filters/FilterPillGroup";
import type { IPOData, CalendarEvent } from "./types";
import { getApiBase } from "@/lib/apiConfig";

type StatusTab = "ALL" | "OPEN" | "UPCOMING" | "LISTED";
type SegmentTab = "ALL" | "MAINBOARD" | "SME";

export default function IpoHomepage() {
  const router = useRouter();
  const API_BASE = getApiBase();
  const [ipos, setIpos] = useState<IPOData[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusTab, setStatusTab] = useState<StatusTab>("ALL");
  const [segmentTab, setSegmentTab] = useState<SegmentTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSection, setActiveSection] = useState<"cards" | "calendar">("cards");

  const fetchIpos = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/ipo/list?status=${statusTab}&segment=${segmentTab}`);
      if (res.ok) {
        const data = await res.json();
        setIpos(data);
      }
    } catch (err) {
      console.error("Error fetching IPOs:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCalendar = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/ipo/calendar`);
      if (res.ok) {
        setCalendarEvents(await res.json());
      }
    } catch (err) {
      console.error("Error fetching IPO calendar:", err);
    }
  };

  const handleTriggerAnalysis = async () => {
    setAnalyzing(true);
    try {
      const res = await fetch(`${API_BASE}/api/ipo/analyze-live`, { method: "POST" });
      if (res.ok) await fetchIpos();
    } catch (err) {
      console.error("Error triggering analysis:", err);
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    fetchIpos();
    fetchCalendar();
  }, []);

  useEffect(() => {
    fetchIpos();
  }, [statusTab, segmentTab]);

  // Filter by search
  const filteredIpos = useMemo(() => {
    if (!searchQuery.trim()) return ipos;
    const q = searchQuery.toLowerCase();
    return ipos.filter(
      (ipo) =>
        ipo.company_name.toLowerCase().includes(q) ||
        (ipo.symbol && ipo.symbol.toLowerCase().includes(q)) ||
        (ipo.sector && ipo.sector.toLowerCase().includes(q))
    );
  }, [ipos, searchQuery]);

  // Split by status for sections
  const openIpos = filteredIpos.filter((i) => i.status === "OPEN");
  const upcomingIpos = filteredIpos.filter((i) => i.status === "UPCOMING");
  const listedIpos = filteredIpos.filter((i) => i.status === "LISTED");

  // Summary metrics
  const totalTracked = ipos.length;
  const mainboardCount = ipos.filter((i) => (i.segment === "MAINBOARD" || (i.category !== "SME" && (i.lot_size || 0) < 500))).length;
  const smeCount = ipos.filter((i) => (i.segment === "SME" || i.category === "SME" || (i.lot_size || 0) >= 500)).length;
  const openCount = ipos.filter((i) => i.status === "OPEN").length;
  const highConvictionCount = ipos.filter((i) => (i.ai_score ?? 0) >= 70).length;
  const totalCapitalCr = ipos
    .reduce((acc, curr) => acc + (curr.issue_size_cr || 0), 0)
    .toLocaleString("en-IN");

  const handleViewDetail = (id: number) => {
    router.push(`/ipo-analyzer/${id}`);
  };

  const segmentTabs: { id: SegmentTab; label: string; count?: number }[] = [
    { id: "ALL", label: "All Segments", count: totalTracked },
    { id: "MAINBOARD", label: "🏢 Mainboard (NSE/BSE)", count: mainboardCount },
    { id: "SME", label: "🚀 SME Platform", count: smeCount },
  ];

  const statusTabs: { id: StatusTab; label: string; count?: number }[] = [
    { id: "ALL", label: "All Statuses", count: totalTracked },
    { id: "OPEN", label: "Open Now", count: openCount },
    { id: "UPCOMING", label: "Upcoming" },
    { id: "LISTED", label: "Recently Listed" },
  ];

  return (
    <AppShell
      symbol="RELIANCE.NS"
      onSearch={(sym) => router.push(`/?symbol=${encodeURIComponent(sym)}`)}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-border/60 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400 border border-blue-500/30">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-mono text-xl font-bold tracking-tight text-foreground flex items-center gap-2 flex-wrap">
                <span>Indian IPO Analyzer</span>
                <span className="rounded bg-blue-500/20 px-2 py-0.5 text-[10px] font-mono font-semibold text-blue-300 border border-blue-500/40 uppercase">
                  Mainboard &amp; SME
                </span>
                <a
                  href="https://www.chittorgarh.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 border border-blue-500/30 px-2.5 py-0.5 text-[10px] font-mono font-bold text-blue-400 hover:bg-blue-500/25 transition-colors"
                  title="Data scraped live from chittorgarh.com"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
                  <span>Chittorgarh.com Live</span>
                </a>
                <a
                  href="https://www.screener.in/ipo/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-mono font-bold text-emerald-400 hover:bg-emerald-500/25 transition-colors"
                  title="Data scraped live from screener.in/ipo & screener.in/ipo/recent"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Screener.in Live Sync</span>
                </a>
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Accurate Mainboard (NSE/BSE) &amp; SME (BSE SME/NSE Emerge) division with live GMP &amp; AI valuation audits
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchIpos}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-3 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-muted-foreground ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleTriggerAnalysis}
            disabled={analyzing}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-md hover:bg-blue-500 transition-all disabled:opacity-60"
          >
            <Sparkles className={`h-4 w-4 ${analyzing ? "animate-spin" : ""}`} />
            <span>{analyzing ? "Analyzing..." : "Run Live Analysis"}</span>
          </button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4">
          <div className="flex items-center justify-between text-blue-300">
            <span className="text-[11px] font-mono font-medium">Mainboard (NSE/BSE)</span>
            <Layers className="h-4 w-4 text-blue-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-blue-400">{mainboardCount}</span>
            <span className="text-[11px] text-muted-foreground">IPOs</span>
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="flex items-center justify-between text-amber-300">
            <span className="text-[11px] font-mono font-medium">SME (BSE/NSE Emerge)</span>
            <Star className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-amber-400">{smeCount}</span>
            <span className="text-[11px] text-muted-foreground">IPOs</span>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-medium text-emerald-300">Open Now</span>
            <Activity className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-emerald-400">{openCount}</span>
            <span className="text-[11px] text-emerald-500/80">Active</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface-1/90 p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-medium text-muted-foreground">Total Issue Capital</span>
            <TrendingUp className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-cyan-400">₹{totalCapitalCr} Cr</span>
          </div>
        </div>
      </div>

      {/* Autonomous IPO ML Model & Daily Accuracy Calibration Engine */}
      <IpoModelCalibrationCard onRetrainComplete={fetchIpos} />

      {/* Page-Specific Filter Bar */}
      <PageFilterBar
        title="IPO Filters"
        badgeCount={filteredIpos.length}
        badgeLabel={`of ${ipos.length} IPOs`}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search IPO name, symbol, sector…"
        hasActiveFilters={Boolean(searchQuery || statusTab !== "ALL" || segmentTab !== "ALL" || activeSection !== "cards")}
        onResetFilters={() => {
          setSearchQuery("");
          setStatusTab("ALL");
          setSegmentTab("ALL");
          setActiveSection("cards");
        }}
        actions={
          <button
            type="button"
            onClick={() => setActiveSection(activeSection === "calendar" ? "cards" : "calendar")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-mono font-medium transition-all ${
              activeSection === "calendar"
                ? "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                : "border border-border/80 bg-surface-2/60 text-muted-foreground hover:bg-surface-3 hover:text-foreground"
            }`}
          >
            <Calendar className="h-3.5 w-3.5 text-purple-400" />
            <span>{activeSection === "calendar" ? "Show Cards" : "IPO Calendar"}</span>
          </button>
        }
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full">
          {/* Board Segment Selector (Mainboard vs SME) */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-muted-foreground uppercase">Board:</span>
            <FilterPillGroup
              options={segmentTabs.map((s) => ({
                id: s.id,
                label: s.label,
                count: s.count,
              }))}
              selectedId={segmentTab}
              onChange={(val) => setSegmentTab(val as SegmentTab)}
            />
          </div>

          <div className="hidden sm:block h-4 w-px bg-border" />

          {/* Status Filter Pills */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-muted-foreground uppercase">Status:</span>
            <FilterPillGroup
              options={statusTabs.map((t) => ({
                id: t.id,
                label: t.label,
                count: t.count,
              }))}
              selectedId={statusTab}
              onChange={(val) => setStatusTab(val as StatusTab)}
            />
          </div>
        </div>
      </PageFilterBar>

      {/* Calendar View */}
      {activeSection === "calendar" && (
        <IpoCalendar events={calendarEvents} />
      )}

      {/* Cards View */}
      {activeSection === "cards" && (
        <>
          {loading ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-border bg-surface-1">
              <div className="flex flex-col items-center gap-2">
                <RefreshCw className="h-6 w-6 animate-spin text-blue-400" />
                <span className="text-xs font-mono text-muted-foreground">Loading Mainboard IPOs...</span>
              </div>
            </div>
          ) : filteredIpos.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-1/50 p-6 text-center">
              <Search className="h-8 w-8 text-muted-foreground mb-2" />
              <p className="text-sm font-medium text-foreground">No Mainboard IPOs match your criteria.</p>
              <p className="text-xs text-muted-foreground mt-1">
                Try adjusting your search or click &quot;Run Live Analysis&quot; to refresh data.
              </p>
            </div>
          ) : statusTab === "ALL" ? (
            /* ALL: Show sectioned view */
            <div className="space-y-8">
              {/* Open Now */}
              {openIpos.length > 0 && (
                <section>
                  <div className="flex items-center gap-2 mb-4">
                    <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    <h2 className="font-mono text-sm font-bold text-foreground uppercase tracking-wider">
                      Open Now
                    </h2>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-400 border border-emerald-500/30">
                      {openIpos.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {openIpos.map((ipo) => (
                      <IpoCard key={ipo.id} ipo={ipo} onViewDetail={handleViewDetail} />
                    ))}
                  </div>
                </section>
              )}

              {/* Upcoming */}
              {upcomingIpos.length > 0 && (
                <section>
                  <div className="flex items-center gap-2 mb-4">
                    <h2 className="font-mono text-sm font-bold text-foreground uppercase tracking-wider">
                      Upcoming
                    </h2>
                    <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px] font-mono font-bold text-purple-400 border border-purple-500/30">
                      {upcomingIpos.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {upcomingIpos.map((ipo) => (
                      <IpoCard key={ipo.id} ipo={ipo} onViewDetail={handleViewDetail} />
                    ))}
                  </div>
                </section>
              )}

              {/* Recently Listed */}
              {listedIpos.length > 0 && (
                <section>
                  <div className="flex items-center gap-2 mb-4">
                    <h2 className="font-mono text-sm font-bold text-foreground uppercase tracking-wider">
                      Recently Listed
                    </h2>
                    <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-mono font-bold text-blue-400 border border-blue-500/30">
                      {listedIpos.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {listedIpos.map((ipo) => (
                      <IpoCard key={ipo.id} ipo={ipo} onViewDetail={handleViewDetail} />
                    ))}
                  </div>
                </section>
              )}
            </div>
          ) : (
            /* Filtered view */
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredIpos.map((ipo) => (
                <IpoCard key={ipo.id} ipo={ipo} onViewDetail={handleViewDetail} />
              ))}
            </div>
          )}
        </>
      )}

        {/* Disclaimer */}
        <div className="rounded-lg border border-border/50 bg-surface-2/40 p-4 text-[11px] text-muted-foreground font-mono leading-relaxed">
          <p>
            <strong>Disclaimer:</strong> This analyzer is for informational and educational purposes only.
            IPO investments involve market risk. GMP is unofficial and does not guarantee listing performance.
            AI-generated analysis is not personalized investment advice. Investors should review the official
            RHP/DRHP and exchange filings before making investment decisions.
          </p>
        </div>
      </div>
    </AppShell>
  );
}

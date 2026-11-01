"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Rocket,
  Clock,
  FileCheck2,
  RotateCcw,
  Building2,
  TrendingUp,
  ArrowRight,
  ExternalLink,
  Sparkles,
  Layers,
  X,
  Info,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  Flame,
  ShieldCheck,
  Target,
} from "lucide-react";
import type { CalendarEvent, IPOVerdict } from "./types";
import { VERDICT_CONFIG } from "./types";

interface IpoCalendarProps {
  events: CalendarEvent[];
}

const EVENT_CONFIG: Record<
  string,
  {
    label: string;
    icon: typeof Rocket;
    bgClass: string;
    borderClass: string;
    textClass: string;
    dotClass: string;
  }
> = {
  "IPO Opens": {
    label: "IPO Opens",
    icon: Rocket,
    bgClass: "bg-emerald-500/15 hover:bg-emerald-500/25",
    borderClass: "border-emerald-500/35",
    textClass: "text-emerald-400",
    dotClass: "bg-emerald-400",
  },
  "IPO Closes": {
    label: "IPO Closes",
    icon: Clock,
    bgClass: "bg-amber-500/15 hover:bg-amber-500/25",
    borderClass: "border-amber-500/35",
    textClass: "text-amber-400",
    dotClass: "bg-amber-400",
  },
  Allotment: {
    label: "Allotment",
    icon: FileCheck2,
    bgClass: "bg-blue-500/15 hover:bg-blue-500/25",
    borderClass: "border-blue-500/35",
    textClass: "text-blue-400",
    dotClass: "bg-blue-400",
  },
  Refund: {
    label: "Refund",
    icon: RotateCcw,
    bgClass: "bg-purple-500/15 hover:bg-purple-500/25",
    borderClass: "border-purple-500/35",
    textClass: "text-purple-400",
    dotClass: "bg-purple-400",
  },
  "Demat Credit": {
    label: "Demat Credit",
    icon: Building2,
    bgClass: "bg-cyan-500/15 hover:bg-cyan-500/25",
    borderClass: "border-cyan-500/35",
    textClass: "text-cyan-400",
    dotClass: "bg-cyan-400",
  },
  Listing: {
    label: "Listing Debut",
    icon: TrendingUp,
    bgClass: "bg-rose-500/15 hover:bg-rose-500/25",
    borderClass: "border-rose-500/35",
    textClass: "text-rose-400",
    dotClass: "bg-rose-400",
  },
};

export default function IpoCalendar({ events }: IpoCalendarProps) {
  const router = useRouter();
  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [selectedSegment, setSelectedSegment] = useState<string>("ALL");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedDateMilestoneFilter, setSelectedDateMilestoneFilter] = useState<string>("ALL");

  const [selectedIpoModal, setSelectedIpoModal] = useState<CalendarEvent | null>(null);

  const monthName = new Date(currentYear, currentMonth).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay();

  const calendarDays = useMemo(() => {
    const days: (number | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) days.push(null);
    for (let d = 1; d <= daysInMonth; d++) days.push(d);
    return days;
  }, [currentMonth, currentYear, daysInMonth, firstDayOfWeek]);

  // Filter events
  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const typeMatch = selectedType === "ALL" || ev.type === selectedType;
      const isSme = ev.segment === "SME" || ev.category === "SME" || ev.company.toLowerCase().includes("sme") || (ev.lot_size || 0) >= 400;
      const segmentMatch =
        selectedSegment === "ALL" ||
        (selectedSegment === "MAINBOARD" && !isSme) ||
        (selectedSegment === "SME" && isSme);
      return typeMatch && segmentMatch;
    });
  }, [events, selectedType, selectedSegment]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const ev of filteredEvents) {
      const d = ev.date;
      if (!map[d]) map[d] = [];
      map[d].push(ev);
    }
    return map;
  }, [filteredEvents]);

  const getDateStr = (day: number) => {
    const m = String(currentMonth + 1).padStart(2, "0");
    const d = String(day).padStart(2, "0");
    return `${currentYear}-${m}-${d}`;
  };

  const prevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const nextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const jumpToToday = () => {
    setCurrentMonth(today.getMonth());
    setCurrentYear(today.getFullYear());
    setSelectedDate(
      `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
    );
    setSelectedDateMilestoneFilter("ALL");
  };

  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const activeDateEvents = selectedDate ? eventsByDate[selectedDate] || [] : [];

  const displayedActiveDateEvents = useMemo(() => {
    if (selectedDateMilestoneFilter === "ALL") return activeDateEvents;
    if (selectedDateMilestoneFilter === "Refund/Demat") {
      return activeDateEvents.filter(
        (ev) => ev.type === "Refund" || ev.type === "Demat Credit"
      );
    }
    return activeDateEvents.filter((ev) => ev.type === selectedDateMilestoneFilter);
  }, [activeDateEvents, selectedDateMilestoneFilter]);

  const selectedDateCounts = useMemo(() => {
    const counts = {
      closes: 0,
      allotment: 0,
      opens: 0,
      listing: 0,
      refundDemat: 0,
    };
    for (const ev of activeDateEvents) {
      if (ev.type === "IPO Closes") counts.closes++;
      else if (ev.type === "Allotment") counts.allotment++;
      else if (ev.type === "IPO Opens") counts.opens++;
      else if (ev.type === "Listing") counts.listing++;
      else if (ev.type === "Refund" || ev.type === "Demat Credit") counts.refundDemat++;
    }
    return counts;
  }, [activeDateEvents]);

  const handleOpenIpoInfo = (ev: CalendarEvent) => {
    setSelectedIpoModal(ev);
  };

  const handleNavigateToIpo = (ev: CalendarEvent) => {
    if (ev.id) {
      router.push(`/ipo-analyzer/${ev.id}`);
    } else {
      setSelectedIpoModal(ev);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-surface-1/90 p-5 backdrop-blur-md shadow-xl space-y-5">
      {/* Top Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/50 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400 border border-blue-500/30">
              <CalendarIcon className="h-4 w-4" />
            </div>
            <h3 className="font-mono text-base font-bold text-foreground tracking-tight">
              Interactive IPO Milestone Calendar
            </h3>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Track exact dates for IPO Opens, Issue Closes, Allotment Status, Demat Credits &amp; Listing Debuts. Click any event to navigate.
          </p>
        </div>

        {/* Month Navigation */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={jumpToToday}
            className="rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-xs font-mono font-medium text-foreground hover:bg-surface-3 transition-colors"
          >
            Today
          </button>
          <div className="flex items-center rounded-lg border border-border bg-surface-2 p-0.5">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1 hover:bg-surface-3 rounded text-muted-foreground hover:text-foreground transition-colors"
              title="Previous Month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono text-xs font-bold text-foreground px-3 min-w-[130px] text-center">
              {monthName}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1 hover:bg-surface-3 rounded text-muted-foreground hover:text-foreground transition-colors"
              title="Next Month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
        {/* Event Type Filter */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground text-[11px] mr-1">Milestone:</span>
          {[
            { id: "ALL", label: "All Milestones" },
            { id: "IPO Opens", label: "Opens 🚀", color: "text-emerald-400" },
            { id: "IPO Closes", label: "Closes ⏳", color: "text-amber-400" },
            { id: "Allotment", label: "Allotment 📋", color: "text-blue-400" },
            { id: "Listing", label: "Listing 🔔", color: "text-rose-400" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedType(tab.id)}
              className={`rounded-lg px-2.5 py-1 transition-all ${
                selectedType === tab.id
                  ? "bg-blue-600 text-white font-bold shadow-sm"
                  : "bg-surface-2 text-muted-foreground hover:text-foreground hover:bg-surface-3 border border-border/60"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Market Cap Segment Filter */}
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground text-[11px] mr-1">Board:</span>
          {[
            { id: "ALL", label: "All Boards" },
            { id: "MAINBOARD", label: "Mainboard" },
            { id: "SME", label: "SME Platform" },
          ].map((seg) => (
            <button
              key={seg.id}
              type="button"
              onClick={() => setSelectedSegment(seg.id)}
              className={`rounded-lg px-2 py-1 text-[11px] transition-all ${
                selectedSegment === seg.id
                  ? "bg-foreground/15 text-foreground font-bold border border-foreground/30"
                  : "bg-surface-2 text-muted-foreground hover:text-foreground border border-border/50"
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>
      </div>

      {/* Legend Indicator */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-[10px] font-mono bg-surface-2/60 p-2.5 rounded-lg border border-border/40">
        {Object.entries(EVENT_CONFIG).map(([key, cfg]) => {
          const Icon = cfg.icon;
          return (
            <div key={key} className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${cfg.dotClass}`} />
              <span className="font-semibold text-foreground/80">{cfg.label}</span>
            </div>
          );
        })}
      </div>

      {/* Main Calendar Grid */}
      <div className="grid grid-cols-7 gap-1 bg-border/40 p-1.5 rounded-xl border border-border/80">
        {/* Day Header Row */}
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day, i) => (
          <div
            key={day}
            className={`py-2 text-center text-[10px] font-mono font-bold uppercase rounded ${
              i === 0 || i === 6 ? "text-rose-400/80 bg-surface-2/40" : "text-muted-foreground bg-surface-2/80"
            }`}
          >
            {day}
          </div>
        ))}

        {/* Calendar Day Tiles */}
        {calendarDays.map((day, idx) => {
          if (day === null) {
            return (
              <div
                key={`empty-${idx}`}
                className="bg-surface-1/40 min-h-[90px] rounded-lg border border-transparent"
              />
            );
          }

          const dateStr = getDateStr(day);
          const dayEvents = eventsByDate[dateStr] || [];
          const isToday = dateStr === todayStr;
          const isSelected = dateStr === selectedDate;

          return (
            <div
              key={dateStr}
              onClick={() => setSelectedDate(dateStr)}
              className={`group relative bg-surface-1 min-h-[95px] p-1.5 rounded-lg border transition-all cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? "ring-2 ring-blue-500 bg-blue-500/10 border-blue-500/80 shadow-md"
                  : isToday
                  ? "ring-1 ring-emerald-500/70 bg-emerald-500/5 border-emerald-500/40"
                  : "border-border/40 hover:border-blue-500/40 hover:bg-surface-2/70"
              }`}
            >
              {/* Day Number + Badge Count */}
              <div className="flex items-center justify-between">
                <span
                  className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    isToday
                      ? "bg-emerald-500 text-white font-extrabold"
                      : isSelected
                      ? "bg-blue-600 text-white font-extrabold"
                      : "text-foreground/75 group-hover:text-foreground"
                  }`}
                >
                  {day}
                </span>
                {dayEvents.length > 0 && (
                  <span className="text-[9px] font-mono font-bold text-muted-foreground bg-surface-3 px-1 rounded">
                    {dayEvents.length} {dayEvents.length === 1 ? "event" : "events"}
                  </span>
                )}
              </div>

              {/* Event Pills */}
              <div className="mt-1 space-y-1 overflow-hidden">
                {dayEvents.slice(0, 3).map((ev, i) => {
                  const cfg = EVENT_CONFIG[ev.type] || {
                    label: ev.type,
                    icon: CalendarIcon,
                    bgClass: "bg-surface-3",
                    borderClass: "border-border",
                    textClass: "text-foreground",
                    dotClass: "bg-muted-foreground",
                  };
                  const Icon = cfg.icon;

                  return (
                    <button
                      key={`${ev.company}-${ev.type}-${i}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDate(dateStr);
                        handleOpenIpoInfo(ev);
                      }}
                      className={`w-full text-left rounded px-1.5 py-0.5 text-[9px] font-mono font-bold border transition-transform hover:scale-[1.02] flex items-center gap-1 ${cfg.bgClass} ${cfg.borderClass} ${cfg.textClass}`}
                      title={`${ev.company} — ${ev.type} (${ev.category || "Mainboard"})\nClick to view IPO info & analysis`}
                    >
                      <Icon className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate font-semibold">{ev.company.replace(" Ltd", "").replace(" Limited", "")}</span>
                      <span className="opacity-75 text-[8px] shrink-0">({ev.type.replace("IPO ", "")})</span>
                    </button>
                  );
                })}

                {dayEvents.length > 3 && (
                  <div className="text-[8px] font-mono font-bold text-blue-400 text-center pt-0.5">
                    +{dayEvents.length - 3} more milestones
                  </div>
                )}
              </div>

              {/* Empty state bottom spacer */}
              {dayEvents.length === 0 && <div className="h-2" />}
            </div>
          );
        })}
      </div>

      {/* Selected Day Milestone Details Drawer */}
      {selectedDate && (
        <div className="rounded-xl border border-blue-500/30 bg-surface-2/95 p-4 sm:p-5 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Drawer Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/50 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-400" />
                <h4 className="font-mono text-base font-bold text-foreground">
                  Milestones for {new Date(selectedDate + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                </h4>
              </div>
              <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                Detailed breakdown of IPO closes, allotment finalizations, openings, and listing debuts on this date.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="self-start sm:self-auto text-xs font-mono text-muted-foreground hover:text-foreground hover:underline px-2.5 py-1 rounded bg-surface-3 border border-border"
            >
              Close Drawer ✕
            </button>
          </div>

          {/* Milestone Overview Badges Bar */}
          {activeDateEvents.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {selectedDateCounts.closes > 0 && (
                <div className="flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 px-2.5 py-1 text-xs font-mono font-bold text-amber-400">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{selectedDateCounts.closes} IPO{selectedDateCounts.closes > 1 ? "s" : ""} Closing Today (Bidding Cut-off)</span>
                </div>
              )}
              {selectedDateCounts.allotment > 0 && (
                <div className="flex items-center gap-1.5 rounded-lg bg-blue-500/15 border border-blue-500/40 px-2.5 py-1 text-xs font-mono font-bold text-blue-400">
                  <FileCheck2 className="h-3.5 w-3.5" />
                  <span>{selectedDateCounts.allotment} Allotment{selectedDateCounts.allotment > 1 ? "s" : ""} Finalizing</span>
                </div>
              )}
              {selectedDateCounts.opens > 0 && (
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1 text-xs font-mono font-bold text-emerald-400">
                  <Rocket className="h-3.5 w-3.5" />
                  <span>{selectedDateCounts.opens} IPO{selectedDateCounts.opens > 1 ? "s" : ""} Opening</span>
                </div>
              )}
              {selectedDateCounts.listing > 0 && (
                <div className="flex items-center gap-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 px-2.5 py-1 text-xs font-mono font-bold text-rose-400">
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>{selectedDateCounts.listing} Listing Debut{selectedDateCounts.listing > 1 ? "s" : ""}</span>
                </div>
              )}
              {selectedDateCounts.refundDemat > 0 && (
                <div className="flex items-center gap-1.5 rounded-lg bg-purple-500/15 border border-purple-500/40 px-2.5 py-1 text-xs font-mono font-bold text-purple-400">
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{selectedDateCounts.refundDemat} Refund / Demat Credit</span>
                </div>
              )}
            </div>
          )}

          {/* Sub-Filter Pills for Selected Day */}
          {activeDateEvents.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 pb-1 border-b border-border/40">
              <span className="text-[11px] font-mono text-muted-foreground mr-1">Filter by milestone:</span>
              <button
                type="button"
                onClick={() => setSelectedDateMilestoneFilter("ALL")}
                className={`rounded px-2 py-0.5 text-xs font-mono font-medium transition-colors ${
                  selectedDateMilestoneFilter === "ALL"
                    ? "bg-blue-600 text-white font-bold"
                    : "bg-surface-3 text-muted-foreground hover:text-foreground"
                }`}
              >
                All ({activeDateEvents.length})
              </button>
              {selectedDateCounts.closes > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedDateMilestoneFilter("IPO Closes")}
                  className={`rounded px-2 py-0.5 text-xs font-mono font-medium transition-colors ${
                    selectedDateMilestoneFilter === "IPO Closes"
                      ? "bg-amber-500 text-black font-bold"
                      : "bg-surface-3 text-amber-400 hover:bg-amber-500/20"
                  }`}
                >
                  IPOs Closing ({selectedDateCounts.closes})
                </button>
              )}
              {selectedDateCounts.allotment > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedDateMilestoneFilter("Allotment")}
                  className={`rounded px-2 py-0.5 text-xs font-mono font-medium transition-colors ${
                    selectedDateMilestoneFilter === "Allotment"
                      ? "bg-blue-500 text-white font-bold"
                      : "bg-surface-3 text-blue-400 hover:bg-blue-500/20"
                  }`}
                >
                  Allotment Details ({selectedDateCounts.allotment})
                </button>
              )}
              {selectedDateCounts.opens > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedDateMilestoneFilter("IPO Opens")}
                  className={`rounded px-2 py-0.5 text-xs font-mono font-medium transition-colors ${
                    selectedDateMilestoneFilter === "IPO Opens"
                      ? "bg-emerald-500 text-black font-bold"
                      : "bg-surface-3 text-emerald-400 hover:bg-emerald-500/20"
                  }`}
                >
                  IPOs Opening ({selectedDateCounts.opens})
                </button>
              )}
              {selectedDateCounts.listing > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedDateMilestoneFilter("Listing")}
                  className={`rounded px-2 py-0.5 text-xs font-mono font-medium transition-colors ${
                    selectedDateMilestoneFilter === "Listing"
                      ? "bg-rose-500 text-white font-bold"
                      : "bg-surface-3 text-rose-400 hover:bg-rose-500/20"
                  }`}
                >
                  Listing Debuts ({selectedDateCounts.listing})
                </button>
              )}
              {selectedDateCounts.refundDemat > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedDateMilestoneFilter("Refund/Demat")}
                  className={`rounded px-2 py-0.5 text-xs font-mono font-medium transition-colors ${
                    selectedDateMilestoneFilter === "Refund/Demat"
                      ? "bg-purple-500 text-white font-bold"
                      : "bg-surface-3 text-purple-400 hover:bg-purple-500/20"
                  }`}
                >
                  Refund / Demat ({selectedDateCounts.refundDemat})
                </button>
              )}
            </div>
          )}

          {displayedActiveDateEvents.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2 font-mono">
              No IPO milestones matching your filter on this date.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
              {displayedActiveDateEvents.map((ev, idx) => {
                const cfg = EVENT_CONFIG[ev.type] || {
                  label: ev.type,
                  icon: CalendarIcon,
                  bgClass: "bg-surface-3",
                  borderClass: "border-border",
                  textClass: "text-foreground",
                  dotClass: "bg-muted-foreground",
                };
                const Icon = cfg.icon;

                const isClosing = ev.type === "IPO Closes";
                const isAllotment = ev.type === "Allotment";
                const isOpening = ev.type === "IPO Opens";
                const isListing = ev.type === "Listing";

                return (
                  <div
                    key={`detail-${ev.company}-${ev.type}-${idx}`}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3.5 bg-surface-1/95 transition-all hover:border-blue-500/50 hover:shadow-xl ${cfg.borderClass}`}
                  >
                    <div className="space-y-3">
                      {/* Top Header: Milestone Badge + Category */}
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-mono font-bold border ${cfg.bgClass} ${cfg.borderClass} ${cfg.textClass}`}>
                          <Icon className="h-3.5 w-3.5" />
                          <span>{ev.type}</span>
                        </span>
                        <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[9px] font-mono font-semibold text-muted-foreground uppercase border border-border">
                          {ev.segment === "SME" || ev.category === "SME" || (ev.lot_size || 0) >= 400 ? "SME Platform" : "Mainboard"}
                        </span>
                      </div>

                      {/* Milestone Alert / Context Banner */}
                      {isClosing && (
                        <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-[11px] font-mono text-amber-400 font-semibold flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>Final Bidding Day — Cut-off 5:00 PM IST</span>
                        </div>
                      )}
                      {isAllotment && (
                        <div className="rounded-lg bg-blue-500/10 border border-blue-500/30 px-2.5 py-1.5 text-[11px] font-mono text-blue-400 font-semibold flex items-center gap-1.5">
                          <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                          <span>Basis of Allotment Announcement</span>
                        </div>
                      )}
                      {isOpening && (
                        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1.5 text-[11px] font-mono text-emerald-400 font-semibold flex items-center gap-1.5">
                          <Rocket className="h-3.5 w-3.5 shrink-0" />
                          <span>IPO Bidding Opens (10:00 AM IST)</span>
                        </div>
                      )}
                      {isListing && (
                        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-2.5 py-1.5 text-[11px] font-mono text-rose-400 font-semibold flex items-center gap-1.5">
                          <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                          <span>Stock Listing Debut (BSE &amp; NSE)</span>
                        </div>
                      )}

                      {/* Company Name & Sector */}
                      <div>
                        <h5 className="font-mono text-sm font-bold text-foreground tracking-tight hover:text-blue-400 transition-colors">
                          {ev.company}
                        </h5>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono text-muted-foreground">
                          {ev.symbol && <span className="text-blue-400 font-semibold">{ev.symbol}</span>}
                          {ev.sector && <span>• {ev.sector}</span>}
                        </div>
                      </div>

                      {/* Milestone-Specific Action Guidance */}
                      {ev.guidance && (
                        <div className="rounded-lg bg-surface-2/90 p-2.5 border border-border/60 text-[11px] font-mono text-muted-foreground leading-relaxed">
                          <span className="text-foreground/90 font-medium block mb-0.5">📌 Schedule Info:</span>
                          {ev.guidance}
                        </div>
                      )}

                      {/* Financials & Issue Metrics */}
                      <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-muted-foreground bg-surface-2/70 p-2.5 rounded-lg border border-border/40">
                        {ev.issue_price && (
                          <div>
                            <span className="text-[9px] text-muted-foreground/70 block">Issue Price</span>
                            <span className="text-foreground font-semibold">{ev.issue_price}</span>
                          </div>
                        )}
                        {ev.lot_size && (
                          <div>
                            <span className="text-[9px] text-muted-foreground/70 block">Lot Size</span>
                            <span className="text-foreground font-semibold">{ev.lot_size} Shares</span>
                          </div>
                        )}
                        {ev.issue_size_cr && (
                          <div>
                            <span className="text-[9px] text-muted-foreground/70 block">Issue Size</span>
                            <span className="text-foreground font-semibold">₹{ev.issue_size_cr} Cr</span>
                          </div>
                        )}
                        {ev.gmp_percentage !== undefined && ev.gmp_percentage !== null && ev.gmp_percentage > 0 ? (
                          <div>
                            <span className="text-[9px] text-muted-foreground/70 block">Live GMP</span>
                            <span className="text-emerald-400 font-bold">+{ev.gmp_percentage}% (₹{ev.gmp_amount || 0})</span>
                          </div>
                        ) : (
                          <div>
                            <span className="text-[9px] text-muted-foreground/70 block">Total Subscribed</span>
                            <span className="text-blue-400 font-semibold">{ev.total_subscription || 0}x</span>
                          </div>
                        )}
                        {ev.registrar && isAllotment && (
                          <div className="col-span-2 pt-1 border-t border-border/40">
                            <span className="text-[9px] text-muted-foreground/70 block">Registrar</span>
                            <span className="text-foreground font-medium">{ev.registrar}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenIpoInfo(ev)}
                        className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-surface-3 hover:bg-surface-4 px-2.5 py-1.5 text-xs font-mono font-bold text-foreground transition-colors border border-border"
                      >
                        <Info className="h-3.5 w-3.5 text-blue-400" />
                        <span>{isAllotment ? "Allotment & IPO Info" : "Quick Info"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNavigateToIpo(ev)}
                        className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-500 px-2.5 py-1.5 text-xs font-mono font-bold text-white transition-colors shadow-sm"
                      >
                        <span>Full Analysis</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Interactive IPO Quick-View Modal */}
      {selectedIpoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="relative w-full max-w-2xl rounded-2xl border border-blue-500/40 bg-surface-1 shadow-2xl p-6 space-y-5 text-foreground">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-border/60 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-blue-500/20 text-blue-400 px-2 py-0.5 text-[10px] font-mono font-bold border border-blue-500/40">
                    {selectedIpoModal.segment === "SME" || selectedIpoModal.category === "SME" || (selectedIpoModal.lot_size || 0) >= 400 ? "SME IPO" : "MAINBOARD IPO"}
                  </span>
                  {selectedIpoModal.status && (
                    <span className="rounded bg-surface-3 text-muted-foreground px-2 py-0.5 text-[10px] font-mono font-bold border border-border">
                      {selectedIpoModal.status}
                    </span>
                  )}
                  {selectedIpoModal.ai_verdict && (
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-mono font-bold border ${
                        selectedIpoModal.ai_verdict === "SUBSCRIBE"
                          ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40"
                          : selectedIpoModal.ai_verdict === "AVOID"
                          ? "bg-rose-500/20 text-rose-400 border-rose-500/40"
                          : "bg-amber-500/20 text-amber-400 border-amber-500/40"
                      }`}
                    >
                      AI Verdict: {selectedIpoModal.ai_verdict.replace(/_/g, " ")}
                    </span>
                  )}
                </div>
                <h3 className="font-mono text-xl font-bold tracking-tight text-white flex items-center gap-2">
                  {selectedIpoModal.company}
                  {selectedIpoModal.symbol && (
                    <span className="text-xs font-normal text-muted-foreground">({selectedIpoModal.symbol})</span>
                  )}
                </h3>
                {selectedIpoModal.sector && (
                  <p className="text-xs font-mono text-muted-foreground">
                    Sector: <span className="text-foreground font-medium">{selectedIpoModal.sector}</span>
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedIpoModal(null)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-3 hover:text-foreground transition-colors"
                title="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Core IPO Financials & Issue Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="rounded-lg bg-surface-2 p-3 border border-border">
                <div className="text-[10px] text-muted-foreground uppercase">Issue Price</div>
                <div className="text-sm font-bold text-foreground mt-0.5">
                  {selectedIpoModal.issue_price || "TBA"}
                </div>
              </div>

              <div className="rounded-lg bg-surface-2 p-3 border border-border">
                <div className="text-[10px] text-muted-foreground uppercase">Lot Size</div>
                <div className="text-sm font-bold text-foreground mt-0.5">
                  {selectedIpoModal.lot_size ? `${selectedIpoModal.lot_size} Shares` : "TBA"}
                </div>
              </div>

              <div className="rounded-lg bg-surface-2 p-3 border border-border">
                <div className="text-[10px] text-muted-foreground uppercase">Issue Size</div>
                <div className="text-sm font-bold text-foreground mt-0.5">
                  {selectedIpoModal.issue_size_cr ? `₹${selectedIpoModal.issue_size_cr} Cr` : "TBA"}
                </div>
              </div>

              <div className="rounded-lg bg-surface-2 p-3 border border-border">
                <div className="text-[10px] text-muted-foreground uppercase">Live GMP</div>
                <div className="text-sm font-bold text-emerald-400 mt-0.5 flex items-center gap-1">
                  {selectedIpoModal.gmp_percentage !== undefined && selectedIpoModal.gmp_percentage !== null && selectedIpoModal.gmp_percentage > 0 ? (
                    <>
                      <Flame className="h-3.5 w-3.5 text-amber-400" />
                      +{selectedIpoModal.gmp_percentage}% (₹{selectedIpoModal.gmp_amount || 0})
                    </>
                  ) : (
                    <span className="text-muted-foreground">0% (Neutral)</span>
                  )}
                </div>
              </div>

              {selectedIpoModal.fresh_issue_cr !== undefined && selectedIpoModal.fresh_issue_cr !== null && (
                <div className="rounded-lg bg-surface-2 p-3 border border-border">
                  <div className="text-[10px] text-muted-foreground uppercase">Fresh Issue</div>
                  <div className="text-sm font-bold text-cyan-400 mt-0.5">
                    ₹{selectedIpoModal.fresh_issue_cr} Cr
                  </div>
                </div>
              )}

              {selectedIpoModal.ofs_size_cr !== undefined && selectedIpoModal.ofs_size_cr !== null && (
                <div className="rounded-lg bg-surface-2 p-3 border border-border">
                  <div className="text-[10px] text-muted-foreground uppercase">OFS Portion</div>
                  <div className="text-sm font-bold text-amber-400 mt-0.5">
                    ₹{selectedIpoModal.ofs_size_cr} Cr
                  </div>
                </div>
              )}

              {selectedIpoModal.total_subscription !== undefined && selectedIpoModal.total_subscription !== null && (
                <div className="rounded-lg bg-surface-2 p-3 border border-border">
                  <div className="text-[10px] text-muted-foreground uppercase">Total Subscription</div>
                  <div className="text-sm font-bold text-blue-400 mt-0.5">
                    {selectedIpoModal.total_subscription}x
                  </div>
                </div>
              )}

              {selectedIpoModal.pe_ratio !== undefined && selectedIpoModal.pe_ratio !== null && (
                <div className="rounded-lg bg-surface-2 p-3 border border-border">
                  <div className="text-[10px] text-muted-foreground uppercase">P/E vs Industry</div>
                  <div className="text-sm font-bold text-foreground mt-0.5">
                    {selectedIpoModal.pe_ratio}x <span className="text-xs text-muted-foreground font-normal">(Ind: {selectedIpoModal.industry_pe || "—"}x)</span>
                  </div>
                </div>
              )}
            </div>

            {/* Timeline Breakdown */}
            <div className="rounded-xl bg-surface-2/60 border border-border p-3.5 space-y-2.5 font-mono">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-blue-400" />
                  <span>IPO Schedule &amp; Allotment Milestones</span>
                </div>
                {selectedIpoModal.registrar && (
                  <span className="text-[10px] text-muted-foreground">
                    Registrar: <span className="text-foreground font-semibold">{selectedIpoModal.registrar}</span>
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs pt-1">
                <div className="bg-surface-1/80 p-2 rounded border border-border/50">
                  <span className="text-[10px] text-muted-foreground block">Issue Opens</span>
                  <span className="font-semibold text-emerald-400">{selectedIpoModal.open_date || selectedIpoModal.date}</span>
                </div>
                <div className="bg-surface-1/80 p-2 rounded border border-border/50">
                  <span className="text-[10px] text-muted-foreground block">Issue Closes (Cutoff)</span>
                  <span className="font-semibold text-amber-400">{selectedIpoModal.close_date || "—"}</span>
                </div>
                <div className="bg-surface-1/80 p-2 rounded border border-border/50">
                  <span className="text-[10px] text-muted-foreground block">Basis of Allotment</span>
                  <span className="font-semibold text-blue-400">{selectedIpoModal.allotment_date || "—"}</span>
                </div>
                <div className="bg-surface-1/80 p-2 rounded border border-border/50">
                  <span className="text-[10px] text-muted-foreground block">Refund Initiation</span>
                  <span className="font-semibold text-purple-400">{selectedIpoModal.refund_date || "—"}</span>
                </div>
                <div className="bg-surface-1/80 p-2 rounded border border-border/50">
                  <span className="text-[10px] text-muted-foreground block">Demat Credit</span>
                  <span className="font-semibold text-cyan-400">{selectedIpoModal.demat_date || "—"}</span>
                </div>
                <div className="bg-surface-1/80 p-2 rounded border border-border/50">
                  <span className="text-[10px] text-muted-foreground block">Listing Debut</span>
                  <span className="font-semibold text-rose-400">{selectedIpoModal.listing_date || "—"}</span>
                </div>
              </div>
            </div>

            {/* AI Summary / Rationale */}
            {selectedIpoModal.llm_summary && (
              <div className="rounded-xl bg-blue-950/20 border border-blue-500/30 p-3.5 space-y-1.5 font-mono">
                <div className="text-xs font-bold text-blue-400 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI Valuation &amp; Recommendation Overview</span>
                </div>
                <p className="text-xs text-foreground/90 leading-relaxed">
                  {selectedIpoModal.llm_summary}
                </p>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border/60">
              <button
                type="button"
                onClick={() => setSelectedIpoModal(null)}
                className="rounded-lg bg-surface-3 hover:bg-surface-4 px-4 py-2 text-xs font-mono font-semibold text-muted-foreground hover:text-foreground transition-colors border border-border"
              >
                Close
              </button>
              {selectedIpoModal.id && (
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedIpoModal.id;
                    setSelectedIpoModal(null);
                    router.push(`/ipo-analyzer/${id}`);
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-mono font-bold text-white transition-colors shadow-lg shadow-blue-500/20"
                >
                  <span>Open Full 360° Analysis</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


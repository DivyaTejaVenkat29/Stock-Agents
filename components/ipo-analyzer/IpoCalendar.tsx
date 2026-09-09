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
} from "lucide-react";
import type { CalendarEvent } from "./types";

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
      const isSme = ev.category === "SME" || ev.company.toLowerCase().includes("sme");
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
  };

  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const activeDateEvents = selectedDate ? eventsByDate[selectedDate] || [] : [];

  const handleNavigateToIpo = (ev: CalendarEvent) => {
    if (ev.id) {
      router.push(`/ipo-analyzer/${ev.id}`);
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
                        handleNavigateToIpo(ev);
                      }}
                      className={`w-full text-left rounded px-1.5 py-0.5 text-[9px] font-mono font-bold border transition-transform hover:scale-[1.02] flex items-center gap-1 ${cfg.bgClass} ${cfg.borderClass} ${cfg.textClass}`}
                      title={`${ev.company} — ${ev.type} (${ev.category || "Mainboard"})\nClick to view full analysis`}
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

      {/* Selected Day Milestone Details Drawer / Modal Panel */}
      {selectedDate && (
        <div className="rounded-xl border border-blue-500/30 bg-surface-2/90 p-4 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between border-b border-border/50 pb-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-400" />
              <h4 className="font-mono text-sm font-bold text-foreground">
                Milestones for {new Date(selectedDate + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="text-xs font-mono text-muted-foreground hover:text-foreground hover:underline"
            >
              Close Drawer ✕
            </button>
          </div>

          {activeDateEvents.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2 font-mono">
              No IPO milestones scheduled on this date. Select another date from the calendar.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
              {activeDateEvents.map((ev, idx) => {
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
                  <div
                    key={`detail-${ev.company}-${ev.type}-${idx}`}
                    className={`rounded-lg border p-3.5 flex flex-col justify-between gap-3 bg-surface-1/90 transition-all hover:border-blue-500/50 hover:shadow-lg ${cfg.borderClass}`}
                  >
                    <div>
                      {/* Top Header: Badge + Category */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold border ${cfg.bgClass} ${cfg.borderClass} ${cfg.textClass}`}>
                          <Icon className="h-3 w-3" />
                          <span>{ev.type}</span>
                        </span>
                        <span className="rounded bg-surface-3 px-1.5 py-0.5 text-[9px] font-mono font-semibold text-muted-foreground uppercase border border-border">
                          {ev.category === "SME" ? "SME Platform" : "Mainboard"}
                        </span>
                      </div>

                      {/* Company Name */}
                      <h5 className="font-mono text-sm font-bold text-foreground tracking-tight hover:text-blue-400 transition-colors">
                        {ev.company}
                      </h5>

                      {/* Quick Metrics */}
                      <div className="grid grid-cols-2 gap-2 mt-2.5 text-[11px] font-mono text-muted-foreground bg-surface-2/70 p-2 rounded border border-border/40">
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
                        {ev.gmp_percentage !== undefined && ev.gmp_percentage !== null && ev.gmp_percentage > 0 && (
                          <div>
                            <span className="text-[9px] text-muted-foreground/70 block">Live GMP</span>
                            <span className="text-emerald-400 font-bold">+{ev.gmp_percentage}%</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Link Button */}
                    <button
                      type="button"
                      onClick={() => handleNavigateToIpo(ev)}
                      className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-2 text-xs font-mono font-bold text-white transition-colors shadow-sm"
                    >
                      <span>Analyze IPO &amp; Rationale</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

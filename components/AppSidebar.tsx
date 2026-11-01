"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getApiBase } from "@/lib/apiConfig";
import {
  Activity,
  ArrowRight,
  BarChart3,
  BellRing,
  Bot,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Crosshair,
  FileText,
  Flame,
  Globe2,
  Layers,
  LayoutGrid,
  LineChart,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof Activity;
  badge?: string;
  badgeColor?: string;
  description: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/opening-bell",
    label: "Opening Bell & Global",
    shortLabel: "Opening Bell",
    icon: BellRing,
    badge: "8:30 AM",
    badgeColor: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    description: "CNBC/NDTV stocks to watch, US/UK cues, sector performance & positive/negative news impact",
  },
  {
    href: "/",
    label: "Forecast Terminal",
    shortLabel: "Terminal",
    icon: Activity,
    badge: "ML",
    badgeColor: "bg-rev/15 text-rev border-rev/30",
    description: "Multi-scenario financial forecast and quarterly model",
  },
  {
    href: "/nifty100",
    label: "Nifty 100 Targets",
    shortLabel: "Nifty 100",
    icon: Target,
    badge: "100",
    badgeColor: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    description: "Institutional fair-value upside & consensus valuation",
  },
  {
    href: "/quarterly-screener",
    label: "Quarterly Screener",
    shortLabel: "Q-Screener",
    icon: Layers,
    badge: "Q-Results",
    badgeColor: "bg-purple-500/15 text-purple-400 border-purple-500/30",
    description: "Nifty 50 & all-stock quarterly results, YoY/QoQ beats & catalyst tracker",
  },
  {
    href: "/news-analysis",
    label: "News Regimes",
    shortLabel: "Regimes",
    icon: Globe2,
    badge: "Quant",
    badgeColor: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    description: "Macro events, company catalysts & shock volatility",
  },
  {
    href: "/heatmap",
    label: "Sector Heatmap & Live",
    shortLabel: "Heatmap",
    icon: Flame,
    badge: "19 Sec",
    badgeColor: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    description: "Standardized price z-scores & real-time breadth",
  },
  {
    href: "/trading-agents",
    label: "Autonomous Agents",
    shortLabel: "Agents",
    icon: Sparkles,
    badge: "MySQL",
    badgeColor: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
    description: "Multi-agent autonomous paper-trading, ticks & fine-tuning",
  },
  {
    href: "/index-patterns",
    label: "Index Patterns",
    shortLabel: "Patterns",
    icon: Crosshair,
    badge: "5m Live",
    badgeColor: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
    description: "High-conviction Nifty 50, Bank Nifty & Sensex pattern execution matrix",
  },
  {
    href: "/strategy-verifier",
    label: "Strategy Verifier",
    shortLabel: "StratTruth",
    icon: CheckCircle2,
    badge: "Truth Log",
    badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    description: "Verify SMC, Order Blocks, FVGs, ICICI 15m Breaches & Chart Patterns live on TradingView charts",
  },
  {
    href: "/index-rebalancer",
    label: "Index Rebalancer",
    shortLabel: "Rebalance",
    icon: RefreshCw,
    badge: "Semi-Annual",
    badgeColor: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
    description: "Automated semi-annual index stock replacement & removed stock audit",
  },
  {
    href: "/ipo-analyzer",
    label: "Mainboard IPO Analyzer",
    shortLabel: "IPOs",
    icon: Rocket,
    badge: "NSE/BSE",
    badgeColor: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    description: "AI-powered Mainboard IPO research — scoring, valuation & listing analysis",
  },
  {
    href: "/portfolio-research",
    label: "Long-Term & Portfolio",
    shortLabel: "Long-Term",
    icon: ShieldCheck,
    badge: "VALUATION",
    badgeColor: "bg-teal-500/15 text-teal-400 border-teal-500/30",
    description: "Long-term investment research, valuation scanner & portfolio health check",
  },
  {
    href: "/console",
    label: "Zerodha Console",
    shortLabel: "Console",
    icon: BarChart3,
    badge: "P&L",
    badgeColor: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    description: "Zerodha-style daily P&L heatmap calendar, tradebook & charges ledger",
  },
];


export interface QuickTicker {
  symbol: string;
  name: string;
  price: string;
  change: string;
  changeNum?: number;
}

const DEFAULT_WATCHLIST_STOCKS: QuickTicker[] = [
  { symbol: "RELIANCE.NS", name: "Reliance Ind", price: "₹1,302.50", change: "-0.81%" },
  { symbol: "HDFCBANK.NS", name: "HDFC Bank", price: "₹706.65", change: "+0.83%" },
  { symbol: "ICICIBANK.NS", name: "ICICI Bank", price: "₹1,430.00", change: "+0.25%" },
  { symbol: "TCS.NS", name: "TCS", price: "₹2,320.10", change: "-1.19%" },
  { symbol: "INFY.NS", name: "Infosys", price: "₹1,130.30", change: "-0.85%" },
  { symbol: "SBIN.NS", name: "SBI", price: "₹1,023.40", change: "+0.24%" },
  { symbol: "TITAN.NS", name: "Titan Co", price: "₹5,027.00", change: "-0.93%" },
  { symbol: "BAJFINANCE.NS", name: "Bajaj Finance", price: "₹1,049.00", change: "-0.65%" },
];

const SECTOR_QUICK_LINKS = [
  { name: "Banking", icon: Building2, count: "12 stocks" },
  { name: "IT & Tech", icon: Zap, count: "10 stocks" },
  { name: "Auto & EV", icon: Compass, count: "14 stocks" },
  { name: "Energy & Oil", icon: Flame, count: "16 stocks" },
  { name: "Pharma", icon: Crosshair, count: "12 stocks" },
];

interface AppSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  onSelectStock?: (symbol: string) => void;
}

export default function AppSidebar({ isOpen = true, onClose, onSelectStock }: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [timeString, setTimeString] = useState<string>("");
  const [marketStatus, setMarketStatus] = useState<{ isOpen: boolean; text: string }>({
    isOpen: false,
    text: "Pre/Post Market",
  });
  const [watchlist, setWatchlist] = useState<QuickTicker[]>(DEFAULT_WATCHLIST_STOCKS);
  const [isLive, setIsLive] = useState(false);

  // Load collapsed preference
  useEffect(() => {
    try {
      const saved = localStorage.getItem("qf_sidebar_collapsed");
      if (saved !== null) {
        setIsCollapsed(saved === "true");
      }
    } catch {
      // Ignore
    }
  }, []);

  const toggleCollapse = () => {
    const nextState = !isCollapsed;
    setIsCollapsed(nextState);
    try {
      localStorage.setItem("qf_sidebar_collapsed", String(nextState));
    } catch {
      // Ignore
    }
  };

  // Live IST Clock and Market Session Tracker
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      // IST is UTC+5:30
      const istTime = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
      const hours = istTime.getHours();
      const mins = istTime.getMinutes();
      const secs = istTime.getSeconds();
      const timeFormatted = `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")} IST`;
      setTimeString(timeFormatted);

      const day = istTime.getDay(); // 0 = Sun, 6 = Sat
      const isWeekday = day >= 1 && day <= 5;
      const totalMinutes = hours * 60 + mins;
      // NSE Trading: 9:15 AM (555 mins) to 3:30 PM (930 mins)
      const isNseOpen = isWeekday && totalMinutes >= 555 && totalMinutes <= 930;

      if (isNseOpen) {
        setMarketStatus({ isOpen: true, text: "NSE Live (09:15 - 15:30)" });
      } else if (isWeekday && totalMinutes >= 540 && totalMinutes < 555) {
        setMarketStatus({ isOpen: false, text: "NSE Pre-Open" });
      } else {
        setMarketStatus({ isOpen: false, text: "Market Closed" });
      }
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch live ticker quotes from backend
  useEffect(() => {
    let isMounted = true;
    const fetchLiveTickers = async () => {
      try {
        const apiBase = getApiBase();
        const res = await fetch(`${apiBase}/api/market/quick-tickers`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0 && isMounted) {
            setWatchlist(data);
            setIsLive(true);
          }
        }
      } catch {
        // Silently retain DEFAULT_WATCHLIST_STOCKS
      }
    };

    fetchLiveTickers();
    const interval = setInterval(fetchLiveTickers, 30000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const handleStockClick = (symbol: string) => {
    if (onSelectStock) {
      onSelectStock(symbol);
    } else {
      router.push(`/?symbol=${symbol}`);
    }
    if (onClose) onClose();
  };

  return (
    <aside
      className={`fixed top-0 bottom-0 left-0 z-50 flex flex-col border-r border-border bg-surface-1/95 backdrop-blur-xl transition-all duration-300 ${isCollapsed ? "w-18" : "w-64"
        } ${isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
    >
      {/* Brand Header & Toggle */}
      <div className="flex h-14 items-center justify-between border-b border-border/80 px-3.5">
        <Link
          href="/"
          onClick={onClose}
          className={`flex items-center gap-2.5 overflow-hidden transition-opacity hover:opacity-90 ${isCollapsed ? "justify-center w-full" : ""
            }`}
          title="Quarterly Forecast Terminal"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rev/15 text-rev border border-rev/30 shadow-xs">
            <Activity className="h-4 w-4" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col">
              <span className="font-mono text-xs font-bold tracking-wider text-foreground">
                QF·TERMINAL
              </span>
              <span className="text-[10px] font-sans font-medium text-muted-foreground flex items-center gap-1">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>Quant Pro v2.4</span>
              </span>
            </div>
          )}
        </Link>

        {/* Collapse Button on Desktop */}
        <button
          type="button"
          onClick={toggleCollapse}
          className={`hidden lg:flex h-7 w-7 items-center justify-center rounded-md border border-border bg-surface-2 text-muted-foreground hover:text-foreground hover:bg-surface-3 transition-colors ${isCollapsed ? "absolute -right-3 top-3.5 z-50 shadow-md bg-surface-1" : ""
            }`}
          title={isCollapsed ? "Expand Sidebar (Ctrl+[)" : "Collapse Sidebar (Ctrl+[)"}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5 text-rev" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Main Nav Scrollable Area */}
      <div className="flex-1 overflow-y-auto terminal-scroll p-2.5 space-y-5">
        {/* Navigation Group */}
        <div>
          {!isCollapsed && (
            <div className="px-2 pb-1.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground">
              Core Modules
            </div>
          )}
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={`group relative flex items-center rounded-lg px-2.5 py-2 text-xs font-medium transition-all ${isActive
                      ? "bg-rev/15 text-foreground font-semibold border border-rev/30 shadow-xs"
                      : "text-muted-foreground hover:bg-surface-2 hover:text-foreground border border-transparent"
                    } ${isCollapsed ? "justify-center px-2" : "justify-between"}`}
                  title={item.description}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-transform group-hover:scale-110 ${isActive ? "text-rev" : "text-muted-foreground group-hover:text-foreground"
                        }`}
                    />
                    {!isCollapsed && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </div>

                  {!isCollapsed && item.badge && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase border ${item.badgeColor || "bg-surface-2 text-muted-foreground border-border"
                        }`}
                    >
                      {item.badge}
                    </span>
                  )}

                  {/* Active left indicator bar */}
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-rev" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Watchlist & Quick Switcher (when expanded) */}
        {!isCollapsed && (
          <div className="space-y-3 pt-2 border-t border-border/50">
            <div className="flex items-center justify-between px-2 text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Quick Tickers</span>
              <span className="flex items-center gap-1 text-[9px] text-rev font-mono">
                <span className={`h-1.5 w-1.5 rounded-full ${isLive ? "bg-emerald-400 animate-pulse" : "bg-muted-foreground"}`} />
                <span>{isLive ? "Live NSE" : "NSE Top"}</span>
              </span>
            </div>

            <div className="space-y-1">
              {watchlist.map((st) => {
                const isPos = st.change.startsWith("+");
                return (
                  <button
                    key={st.symbol}
                    type="button"
                    onClick={() => handleStockClick(st.symbol)}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-left hover:bg-surface-2/70 text-xs transition-colors group"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-bold text-foreground block group-hover:text-rev transition-colors">
                        {st.name}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {st.price}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${isPos ? "bg-up/10 text-up" : "bg-down/10 text-down"
                        }`}
                    >
                      {st.change}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Sector Quick Jump */}
        {!isCollapsed && (
          <div className="space-y-2 pt-2 border-t border-border/50">
            <div className="px-2 text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground">
              Sector Shortcuts
            </div>

            <div className="grid grid-cols-1 gap-1">
              {SECTOR_QUICK_LINKS.map((sec) => {
                const Icon = sec.icon;
                return (
                  <Link
                    key={sec.name}
                    href="/heatmap"
                    onClick={onClose}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-surface-2/60 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5 text-rev/80" />
                      <span>{sec.name}</span>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {sec.count}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer: Live Clock & NSE Status */}
      <div className="border-t border-border/80 bg-surface-2/40 p-2.5 space-y-1.5">
        {!isCollapsed ? (
          <div>
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Clock className="h-3 w-3 text-rev" />
                <span>{timeString || "09:15:00 IST"}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold ${marketStatus.isOpen
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                    : "bg-surface-2 text-muted-foreground border border-border"
                  }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${marketStatus.isOpen ? "bg-emerald-400 animate-ping" : "bg-muted-foreground"
                    }`}
                />
                <span>{marketStatus.isOpen ? "OPEN" : "CLOSED"}</span>
              </span>
            </div>
            <div className="mt-1 text-[10px] text-muted-foreground font-sans truncate">
              {marketStatus.text}
            </div>
          </div>
        ) : (
          <div className="flex justify-center" title={`${marketStatus.text} - ${timeString}`}>
            <span
              className={`h-2.5 w-2.5 rounded-full ${marketStatus.isOpen ? "bg-emerald-400 animate-pulse" : "bg-muted-foreground"
                }`}
            />
          </div>
        )}
      </div>
    </aside>
  );
}

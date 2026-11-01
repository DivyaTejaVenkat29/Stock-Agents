"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  Command,
  Flame,
  Globe2,
  Menu,
  Minus,
  Rocket,
  Search,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  X,
  ShieldCheck,
} from "lucide-react";
import McpAccuracyAuditModal from "@/components/McpAccuracyAuditModal";
import { searchStockDirectory, type StockDirectoryItem } from "@/lib/stockDirectory";
import type { Scenario, ScenarioMode } from "@/lib/types";

const SECTORS: Record<string, { label: string; tickers: string[] }> = {
  all: { label: "All sectors", tickers: ["AAPL", "NVDA", "MSFT", "RELIANCE.NS", "INFY.NS", "TCS.NS"] },
  tech: { label: "Technology", tickers: ["AAPL", "MSFT", "NVDA", "GOOGL", "INFY.NS", "TCS.NS"] },
  finance: { label: "Financials", tickers: ["JPM", "GS", "HDFCBANK.NS", "ICICIBANK.NS", "SBIN.NS"] },
  energy: { label: "Energy", tickers: ["XOM", "CVX", "RELIANCE.NS", "ONGC.NS", "NTPC.NS"] },
  healthcare: { label: "Healthcare", tickers: ["JNJ", "PFE", "SUNPHARMA.NS", "CIPLA.NS", "DRREDDY.NS"] },
  consumer: { label: "Consumer", tickers: ["AMZN", "WMT", "ITC.NS", "HINDUNILVR.NS", "TITAN.NS"] },
};

export const SCENARIO_LABELS: Record<Scenario, string> = {
  optimistic: "Optimistic",
  base: "Base Case",
  pessimistic: "Pessimistic",
};

export const SCENARIOS: { id: ScenarioMode; label: string; icon: typeof TrendingUp; hint: string }[] = [
  {
    id: "auto",
    label: "Auto Scenario",
    icon: Sparkles,
    hint: "AI recommendation based on surprises, sentiment, and estimates",
  },
  {
    id: "optimistic",
    label: "Optimistic Case",
    icon: TrendingUp,
    hint: "Upper boundary forecast (+1 typical model sigma error)",
  },
  {
    id: "base",
    label: "Base Case",
    icon: Minus,
    hint: "Direct statistical regression model projection",
  },
  {
    id: "pessimistic",
    label: "Pessimistic Case",
    icon: TrendingDown,
    hint: "Lower boundary forecast (-1 typical model sigma error)",
  },
];

interface NavbarProps {
  symbol?: string;
  scenario?: ScenarioMode;
  effectiveScenario?: Scenario;
  loading?: boolean;
  onSearch?: (symbol: string) => void;
  onScenarioChange?: (scenario: ScenarioMode) => void;
  onToggleSidebar?: () => void;
}

export default function Navbar({
  symbol = "AAPL",
  scenario = "auto",
  effectiveScenario = "base",
  loading = false,
  onSearch,
  onScenarioChange,
  onToggleSidebar,
}: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("all");
  const [recent, setRecent] = useState<string[]>([]);
  const [isFocused, setIsFocused] = useState(false);
  const [isMcpAuditOpen, setIsMcpAuditOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Route-aware placeholder text
  const getSearchPlaceholder = () => {
    if (pathname.startsWith("/ipo-analyzer") || pathname.startsWith("/ipo-dashboard")) {
      return "Search IPO companies (e.g. Brainbees, Hyundai)…";
    }
    if (pathname.startsWith("/nifty100")) {
      return "Search Nifty 100 stocks…";
    }
    if (pathname.startsWith("/console")) {
      return "Search tradebook symbol or trade ref…";
    }
    if (pathname.startsWith("/news-analysis")) {
      return "Search stock news catalysts…";
    }
    if (pathname.startsWith("/trading-agents")) {
      return "Search autonomous agent signals & orders…";
    }
    if (pathname.startsWith("/heatmap")) {
      return "Search sector heatmap stocks…";
    }
    return "Search by company name (e.g. Reliance, Tata, Infosys)…";
  };

  // Suggestions calculated by Company Name first, then aliases & symbols
  const suggestions = query.trim().length > 0 ? searchStockDirectory(query, 7) : [];

  useEffect(() => {
    try {
      const saved = localStorage.getItem("qf_recent_tickers");
      if (saved) setRecent(JSON.parse(saved));
    } catch {
      // Ignore
    }
  }, []);

  // Click outside to close autosuggest dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        setIsFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelectStock = (item: StockDirectoryItem | string) => {
    const sym = typeof item === "string" ? item.toUpperCase().trim() : item.symbol;
    if (!sym) return;

    // Update recent
    const updated = [sym, ...recent.filter((t) => t !== sym)].slice(0, 6);
    setRecent(updated);
    try {
      localStorage.setItem("qf_recent_tickers", JSON.stringify(updated));
    } catch {
      // Ignore
    }

    setQuery("");
    setIsFocused(false);
    setSelectedIndex(-1);

    if (onSearch) {
      onSearch(sym);
    } else {
      router.push(`/?symbol=${sym}`);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIndex >= 0 && suggestions[selectedIndex]) {
      handleSelectStock(suggestions[selectedIndex]);
      return;
    }

    const raw = query.trim();
    if (!raw) return;

    // Check if query matched any company name
    const topMatch = suggestions[0];
    if (topMatch && (raw.length > 2 || topMatch.name.toLowerCase().includes(raw.toLowerCase()))) {
      handleSelectStock(topMatch);
    } else {
      handleSelectStock(raw.toUpperCase());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!suggestions.length) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === "Escape") {
      setIsFocused(false);
      setSelectedIndex(-1);
    }
  };

  const navItems = [
    { href: "/", label: "Terminal", icon: Activity },
    { href: "/nifty100", label: "Nifty 100", icon: Target },
    { href: "/news-analysis", label: "News", icon: Globe2 },
    { href: "/heatmap", label: "Heatmap", icon: Flame },
    { href: "/trading-agents", label: "Agents", icon: Sparkles },
    { href: "/ipo-analyzer", label: "IPOs", icon: Rocket },
    { href: "/console", label: "Console", icon: BarChart3 },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/95 backdrop-blur-md">
      {/* Primary Top Bar */}
      <div className="flex h-14 w-full items-center justify-between gap-3 px-3 sm:px-5">
        {/* Sidebar Toggle & Brand */}
        <div className="flex items-center gap-2 sm:gap-3">
          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="lg:hidden flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface-2 text-muted-foreground hover:text-foreground hover:bg-surface-3 transition-colors"
              title="Toggle Sidebar Menu"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-foreground transition-opacity hover:opacity-90">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-rev/15 text-rev border border-rev/30">
              <Activity className="h-4 w-4" />
            </div>
            <span className="font-mono text-xs sm:text-sm tracking-wider">QF·TERMINAL</span>
          </Link>
        </div>

        <nav className="hidden lg:flex items-center gap-1 rounded-lg border border-border/70 bg-surface-2/60 p-1 text-xs font-medium">
          {navItems.map(({ href, label, icon: Icon }) => {
            const isActive = pathname === href || (href !== "/" && pathname.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 transition-all ${isActive
                    ? "bg-background text-foreground font-semibold shadow-xs border border-border/80"
                    : "text-muted-foreground hover:text-foreground hover:bg-surface-3/50"
                  }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isActive ? "text-rev" : "text-muted-foreground"}`} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right Actions: Company Name Search Autocomplete & Sector Dropdown */}
        <div className="flex items-center gap-3">
          <div className="relative w-48 sm:w-72 md:w-88">
            <form onSubmit={submit} className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setIsFocused(true);
                  setSelectedIndex(-1);
                }}
                onFocus={() => setIsFocused(true)}
                onKeyDown={handleKeyDown}
                placeholder={getSearchPlaceholder()}
                className="h-8 w-full rounded-md border border-input bg-muted/40 pl-8 pr-12 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:border-ring focus:bg-background focus:outline-none transition-all"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setSelectedIndex(-1);
                  }}
                  className="absolute right-7 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
              <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5 rounded border border-border bg-background/80 px-1.5 py-0.5 text-[9px] font-mono text-muted-foreground">
                <span>Ctrl K</span>
              </div>
            </form>

            {/* Smart Company Name Suggestions Popover */}
            {isFocused && suggestions.length > 0 && (
              <div
                ref={dropdownRef}
                className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-lg border border-border bg-surface-1 shadow-2xl p-1 max-h-80 overflow-y-auto terminal-scroll animate-in fade-in-50 zoom-in-95"
              >
                <div className="px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground border-b border-border/50 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Building2 className="h-3 w-3 text-rev" />
                    <span>Company Name Matches</span>
                  </span>
                  <span>Use ↑↓ to navigate</span>
                </div>

                <div className="divide-y divide-border/30 mt-0.5">
                  {suggestions.map((item, idx) => {
                    const isSelected = idx === selectedIndex;
                    return (
                      <button
                        key={item.symbol}
                        type="button"
                        onClick={() => handleSelectStock(item)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`w-full flex items-center justify-between p-2 rounded-md text-left transition-colors ${isSelected
                            ? "bg-rev/15 text-foreground"
                            : "hover:bg-surface-2/60 text-secondary"
                          }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="text-xs font-semibold text-foreground truncate flex items-center gap-1.5">
                            <span>{item.name}</span>
                          </div>
                          <div className="text-[10px] text-muted-foreground mt-0.5 truncate">
                            {item.sector} · {item.exchange}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-surface-2 border border-border text-rev">
                            {item.symbol}
                          </span>
                          <ArrowRight className="h-3 w-3 text-muted-foreground" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {pathname === "/" && (
            <select
              value={sector}
              onChange={(e) => {
                const newSec = e.target.value;
                setSector(newSec);
                const targetTickers = SECTORS[newSec]?.tickers;
                if (targetTickers && targetTickers.length > 0 && onSearch) {
                  onSearch(targetTickers[0]);
                }
              }}
              aria-label="Filter by Sector"
              className="hidden sm:block h-8 rounded-md border border-border bg-surface-2 px-2.5 text-xs font-semibold text-foreground focus:border-rev focus:outline-none cursor-pointer shadow-xs transition-colors hover:border-rev/60"
            >
              {Object.entries(SECTORS).map(([id, s]) => (
                <option key={id} value={id} className="bg-surface-1 text-foreground font-medium py-1.5">
                  {s.label}
                </option>
              ))}
            </select>
          )}

          {/* Model Context Protocol Accuracy Status Badge */}
          <button
            type="button"
            onClick={() => setIsMcpAuditOpen(true)}
            className="hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-mono font-bold transition-all shadow-xs cursor-pointer"
            title="Inspect Model Context Protocol (MCP) data accuracy verification radar"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>MCP: 99.8%</span>
          </button>
        </div>
      </div>

      {/* Responsive Horizontal Navigation Tabs for Mobile / Tablet */}
      <div className="flex lg:hidden border-t border-border/60 bg-muted/20 px-4 py-1.5 overflow-x-auto terminal-scroll gap-2">
        {navItems.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs transition-all shrink-0 ${isActive
                  ? "bg-surface-2 text-foreground font-semibold border border-border shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-surface-2/40"
                }`}
            >
              <Icon className={`h-3.5 w-3.5 ${isActive ? "text-rev" : ""}`} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>

      {/* Sub-Header: Quick Tickers Bar (Terminal Page Only) */}
      {pathname === "/" && onSearch && (
        <div className="border-t border-border/40 bg-muted/10 px-4 py-1.5">
          <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto terminal-scroll text-xs">
            {recent.length > 0 && (
              <>
                <span className="shrink-0 font-sans text-[11px] font-semibold text-rev uppercase">
                  Recent:
                </span>
                {recent.map((t) => (
                  <button
                    key={`rec-${t}`}
                    type="button"
                    onClick={() => onSearch(t)}
                    disabled={loading}
                    className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${t === symbol
                        ? "border-rev bg-rev/10 text-rev font-bold"
                        : "border-border bg-muted/40 text-muted-foreground hover:border-rev/60 hover:text-foreground"
                      }`}
                  >
                    {t}
                  </button>
                ))}
                <span className="h-3 w-px bg-border shrink-0 mx-1" />
              </>
            )}

            <span className="shrink-0 font-sans text-[11px] text-muted-foreground">
              {SECTORS[sector].label}:
            </span>
            {SECTORS[sector].tickers.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onSearch(t)}
                disabled={loading}
                className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${t === symbol
                    ? "border-rev text-rev font-bold"
                    : "border-border text-muted-foreground hover:border-rev/60 hover:text-foreground"
                  }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Model Context Protocol Accuracy Audit Modal */}
      <McpAccuracyAuditModal
        isOpen={isMcpAuditOpen}
        onClose={() => setIsMcpAuditOpen(false)}
      />
    </header>
  );
}


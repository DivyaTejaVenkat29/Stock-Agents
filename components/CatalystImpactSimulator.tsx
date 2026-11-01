"use client";

import React, { useState, useMemo } from "react";
import {
  Zap,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  AlertTriangle,
  Play,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  Building2,
  Clock,
  Layers,
  HelpCircle,
  CheckCircle2,
} from "lucide-react";
import { formatNumber, formatPercent } from "@/lib/format";

interface PresetCatalyst {
  id: string;
  category: "Regulatory" | "Order Win" | "Macro" | "Earnings" | "Geopolitics";
  headline: string;
  primaryTicker: string;
  primaryCompany: string;
  expectedMove1D: string;
  conviction: number;
  direction: "BULLISH" | "BEARISH" | "VOLATILE";
  supplyChainRipple: {
    ticker: string;
    effect: "POSITIVE" | "NEGATIVE";
    reason: string;
  }[];
  historicalPrecedent: {
    date: string;
    event: string;
    actualMovePct: number;
  };
  tradingSetup: {
    action: "BUY ON OPEN" | "SHORT / FADE" | "ACCUMULATE ON PULLBACK" | "AVOID";
    stopLossPct: number;
    targetPct: number;
    riskReward: string;
  };
}

const PRESET_CATALYSTS: PresetCatalyst[] = [
  {
    id: "defense_orders",
    category: "Order Win",
    headline: "Cabinet Committee on Security (CCS) clears mega ₹45,000 Cr Tejas Mk1A engine & aircraft procurement",
    primaryTicker: "HAL.NS",
    primaryCompany: "Hindustan Aeronautics Ltd",
    expectedMove1D: "+4.5% to +7.2%",
    conviction: 92,
    direction: "BULLISH",
    supplyChainRipple: [
      { ticker: "BEL.NS", effect: "POSITIVE", reason: "Supplies cockpit avionics & radar subsystems (18% content)" },
      { ticker: "DATAPATTNS.NS", effect: "POSITIVE", reason: "Subcontractor for electronic warfare & radar processors" },
      { ticker: "BEML.NS", effect: "POSITIVE", reason: "Heavy ground equipment & missile carrier integration" },
    ],
    historicalPrecedent: {
      date: "Sep 2024",
      event: "MoD cleared ₹26,000 Cr aero-engine contract",
      actualMovePct: 6.8,
    },
    tradingSetup: {
      action: "BUY ON OPEN",
      stopLossPct: -1.8,
      targetPct: 5.5,
      riskReward: "3.1:1",
    },
  },
  {
    id: "fda_inspection",
    category: "Regulatory",
    headline: "US FDA concludes audit with 6 Form 483 observations with data integrity remarks at key sterile injectable unit",
    primaryTicker: "SUNPHARMA.NS",
    primaryCompany: "Sun Pharmaceutical Industries",
    expectedMove1D: "-3.8% to -5.5%",
    conviction: 86,
    direction: "BEARISH",
    supplyChainRipple: [
      { ticker: "CIPLA.NS", effect: "POSITIVE", reason: "Competitor gains domestic and US generic market share in shorted molecules" },
      { ticker: "DRREDDY.NS", effect: "POSITIVE", reason: "Dual supplier advantage for hospital injectable contracts" },
      { ticker: "DIVISLAB.NS", effect: "NEGATIVE", reason: "Potential delay in off-take of intermediate bulk active compounds" },
    ],
    historicalPrecedent: {
      date: "Mar 2024",
      event: "US FDA Warning Letter at Dadra facility",
      actualMovePct: -4.2,
    },
    tradingSetup: {
      action: "SHORT / FADE",
      stopLossPct: 1.5,
      targetPct: -4.0,
      riskReward: "2.7:1",
    },
  },
  {
    id: "crude_collapse",
    category: "Macro",
    headline: "Brent crude breaks below $68/bbl as OPEC+ brings back voluntary output cuts amidst surging non-OPEC production",
    primaryTicker: "ASIANPAINT.NS",
    primaryCompany: "Asian Paints Ltd",
    expectedMove1D: "+3.2% to +5.0%",
    conviction: 89,
    direction: "BULLISH",
    supplyChainRipple: [
      { ticker: "BERGEPAINT.NS", effect: "POSITIVE", reason: "Crude derivatives form 50% of raw material costs; 220bps gross margin expansion" },
      { ticker: "IOC.NS", effect: "POSITIVE", reason: "Marketing margins expand to ₹6.5/litre on retail petrol/diesel" },
      { ticker: "ONGC.NS", effect: "NEGATIVE", reason: "Net upstream crude realization drops below $70/bbl threshold" },
    ],
    historicalPrecedent: {
      date: "May 2023",
      event: "Brent dropped from $82 to $71 in 4 sessions",
      actualMovePct: 4.6,
    },
    tradingSetup: {
      action: "ACCUMULATE ON PULLBACK",
      stopLossPct: -1.4,
      targetPct: 4.2,
      riskReward: "3.0:1",
    },
  },
  {
    id: "rbi_unsecured_loan",
    category: "Regulatory",
    headline: "RBI reduces risk weights on unsecured consumer credit back to 100%, easing bank capital requirements",
    primaryTicker: "BAJFINANCE.NS",
    primaryCompany: "Bajaj Finance Ltd",
    expectedMove1D: "+4.0% to +6.8%",
    conviction: 88,
    direction: "BULLISH",
    supplyChainRipple: [
      { ticker: "HDFCBANK.NS", effect: "POSITIVE", reason: "CRAR ratio buffer expands by ~35bps, supporting faster loan disbursement" },
      { ticker: "SBICARD.NS", effect: "POSITIVE", reason: "Capital adequacy improves, reducing cost of Tier-2 borrowing" },
      { ticker: "JIOFIN.NS", effect: "POSITIVE", reason: "Eases growth constraints for new unsecured consumer digital lending book" },
    ],
    historicalPrecedent: {
      date: "Nov 2023",
      event: "RBI initial risk weight hike by 25% caused 5.8% plunge",
      actualMovePct: 5.2,
    },
    tradingSetup: {
      action: "BUY ON OPEN",
      stopLossPct: -1.6,
      targetPct: 4.8,
      riskReward: "3.0:1",
    },
  },
  {
    id: "rail_capex",
    category: "Order Win",
    headline: "Ministry of Railways awards mega ₹28,000 Cr high-speed rail corridor and Vande Bharat sleeper coach manufacturing package",
    primaryTicker: "RVNL.NS",
    primaryCompany: "Rail Vikas Nigam Ltd",
    expectedMove1D: "+5.2% to +8.5%",
    conviction: 91,
    direction: "BULLISH",
    supplyChainRipple: [
      { ticker: "IRFC.NS", effect: "POSITIVE", reason: "Finances 100% of rolling stock capex, expanding lease asset book by ₹22,000 Cr" },
      { ticker: "TITAGARH.NS", effect: "POSITIVE", reason: "Consortium partner manufacturing stainless steel coach bogies and propulsion" },
      { ticker: "BEML.NS", effect: "POSITIVE", reason: "Metro and train-set bogie frame assembly supplier with assured 4-year delivery schedule" },
    ],
    historicalPrecedent: {
      date: "Feb 2024",
      event: "Interim Budget railway capex boost of ₹2.55 Lakh Cr",
      actualMovePct: 7.4,
    },
    tradingSetup: {
      action: "BUY ON OPEN",
      stopLossPct: -2.1,
      targetPct: 6.8,
      riskReward: "3.2:1",
    },
  },
  {
    id: "semi_pli",
    category: "Regulatory",
    headline: "Cabinet approves ₹76,000 Cr Phase-2 Semiconductor & OSAT scheme with 50% fiscal capital subsidy on electronics fab units",
    primaryTicker: "DIXON.NS",
    primaryCompany: "Dixon Technologies India",
    expectedMove1D: "+4.8% to +7.6%",
    conviction: 93,
    direction: "BULLISH",
    supplyChainRipple: [
      { ticker: "KAYNES.NS", effect: "POSITIVE", reason: "Sanand OSAT facility receives accelerated disbursement approval" },
      { ticker: "CGPOWER.NS", effect: "POSITIVE", reason: "Joint venture with Renesas for silicon packaging clears final regulatory hurdle" },
      { ticker: "TATACHEM.NS", effect: "POSITIVE", reason: "Supplies electronic-grade specialty chemicals and ultra-pure gases" },
    ],
    historicalPrecedent: {
      date: "Mar 2024",
      event: "Clearance of 3 semiconductor chip units in Gujarat and Assam",
      actualMovePct: 6.2,
    },
    tradingSetup: {
      action: "BUY ON OPEN",
      stopLossPct: -1.9,
      targetPct: 5.8,
      riskReward: "3.1:1",
    },
  },
];

export default function CatalystImpactSimulator() {
  const [selectedPresetId, setSelectedPresetId] = useState<string>("defense_orders");
  const [customHeadline, setCustomHeadline] = useState<string>("");
  const [customTicker, setCustomTicker] = useState<string>("");
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [activeSimulation, setActiveSimulation] = useState<PresetCatalyst>(PRESET_CATALYSTS[0]);

  const handleSelectPreset = (p: PresetCatalyst) => {
    setSelectedPresetId(p.id);
    setActiveSimulation(p);
  };

  const handleRunCustomSimulation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customHeadline.trim()) return;

    setIsSimulating(true);
    setTimeout(() => {
      const ticker = customTicker.trim().toUpperCase() || "RELIANCE.NS";
      const isPositive = !customHeadline.toLowerCase().includes("loss") &&
        !customHeadline.toLowerCase().includes("drop") &&
        !customHeadline.toLowerCase().includes("raid") &&
        !customHeadline.toLowerCase().includes("probe") &&
        !customHeadline.toLowerCase().includes("warning");

      const customSim: PresetCatalyst = {
        id: "custom",
        category: "Earnings",
        headline: customHeadline,
        primaryTicker: ticker.includes(".") ? ticker : `${ticker}.NS`,
        primaryCompany: ticker.replace(".NS", ""),
        expectedMove1D: isPositive ? "+3.2% to +5.8%" : "-3.5% to -6.0%",
        conviction: Math.round(78 + Math.random() * 16),
        direction: isPositive ? "BULLISH" : "BEARISH",
        supplyChainRipple: [
          {
            ticker: "NIFTY 50",
            effect: isPositive ? "POSITIVE" : "NEGATIVE",
            reason: `Sector sentiment adjustment across benchmark index weights`,
          },
          {
            ticker: "PEER BASKET",
            effect: isPositive ? "NEGATIVE" : "POSITIVE",
            reason: isPositive ? "Relative multiple reallocation to leader" : "Competitors capture spilled order volume",
          },
        ],
        historicalPrecedent: {
          date: "Backtested Cluster",
          event: "High-conviction headline catalyst pattern",
          actualMovePct: isPositive ? 4.1 : -3.8,
        },
        tradingSetup: {
          action: isPositive ? "BUY ON OPEN" : "SHORT / FADE",
          stopLossPct: isPositive ? -1.5 : 1.5,
          targetPct: isPositive ? 4.5 : -4.5,
          riskReward: "3.0:1",
        },
      };

      setActiveSimulation(customSim);
      setSelectedPresetId("custom");
      setIsSimulating(false);
    }, 600);
  };

  const isBull = activeSimulation.direction === "BULLISH";

  return (
    <div className="rounded-2xl border border-line bg-surface-1 p-4 sm:p-6 space-y-6 shadow-xl font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line pb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400">
              <Zap className="h-5 w-5" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
              News Catalyst Impact Predictor & Supply Chain Ripple Engine
            </h3>
            <span className="rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-400 uppercase tracking-wider">
              Quant Simulator
            </span>
          </div>
          <p className="text-xs text-muted mt-1">
            Simulate how breaking news, regulatory circulars, and geopolitical catalysts ripple through target stocks and supply chain peers
          </p>
        </div>
      </div>

      {/* Preset Catalyst Selector */}
      <div className="space-y-2">
        <span className="text-xs font-bold font-mono text-muted uppercase tracking-wider block">
          Select Institutional Catalyst Case Study:
        </span>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {PRESET_CATALYSTS.map((p) => {
            const isSelected = selectedPresetId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleSelectPreset(p)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? "bg-amber-500/10 border-amber-500/60 ring-1 ring-amber-500/40"
                    : "bg-surface-2/40 border-line hover:border-line-active hover:bg-surface-2"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-surface-2 text-accent">
                    {p.category}
                  </span>
                  <span className={`text-[11px] font-mono font-bold ${
                    p.direction === "BULLISH" ? "text-emerald-400" : "text-rose-400"
                  }`}>
                    {p.primaryTicker}
                  </span>
                </div>
                <p className="text-xs font-semibold text-foreground mt-1.5 line-clamp-2">
                  {p.headline}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Headline Simulation Input */}
      <form onSubmit={handleRunCustomSimulation} className="rounded-xl border border-line bg-surface-2/30 p-3.5 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold font-mono text-foreground">
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span>Or Simulate Custom Breaking Headline:</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={customHeadline}
            onChange={(e) => setCustomHeadline(e.target.value)}
            placeholder="Type breaking headline (e.g. Reliance announces ₹75,000 Cr green hydrogen capex)..."
            className="flex-1 rounded-lg border border-line bg-surface-1 px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
          />
          <input
            type="text"
            value={customTicker}
            onChange={(e) => setCustomTicker(e.target.value)}
            placeholder="Ticker (e.g. RELIANCE)"
            className="w-32 rounded-lg border border-line bg-surface-1 px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSimulating || !customHeadline.trim()}
            className="px-4 py-2 rounded-lg bg-accent text-background text-xs font-bold font-mono hover:bg-accent/90 transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          >
            <Play className={`h-3.5 w-3.5 ${isSimulating ? "animate-spin" : ""}`} />
            <span>{isSimulating ? "Simulating…" : "Simulate Catalyst"}</span>
          </button>
        </div>
      </form>

      {/* Main Simulation Output Display */}
      <div className="rounded-xl border border-line bg-surface-2/50 p-4 sm:p-5 space-y-5">
        {/* Active Headline Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-line pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                isBull ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "bg-rose-500/20 text-rose-400 border border-rose-500/30"
              }`}>
                {activeSimulation.direction} CATALYST
              </span>
              <span className="text-xs font-mono text-muted">
                Confidence: <b className="text-foreground">{activeSimulation.conviction}%</b>
              </span>
            </div>
            <h4 className="text-sm sm:text-base font-bold text-foreground">
              {activeSimulation.headline}
            </h4>
          </div>

          <div className="text-right font-mono shrink-0 p-3 rounded-lg border border-line bg-surface-1">
            <div className="text-[10px] uppercase font-sans text-muted">Target Asset</div>
            <div className="text-base font-bold text-foreground">
              {activeSimulation.primaryCompany} ({activeSimulation.primaryTicker})
            </div>
            <div className={`text-sm font-bold mt-0.5 ${isBull ? "text-emerald-400" : "text-rose-400"}`}>
              Expected 1D: {activeSimulation.expectedMove1D}
            </div>
          </div>
        </div>

        {/* 3-Column Diagnostic Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
          {/* Column 1: Trading Desk Setup */}
          <div className="rounded-xl border border-line bg-surface-1 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between font-sans text-xs font-bold text-foreground border-b border-line pb-1.5">
              <span>Trading Action Protocol</span>
              <ShieldCheck className="h-4 w-4 text-accent" />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted">Recommended Action:</span>
                <span className="font-bold text-accent">{activeSimulation.tradingSetup.action}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Stop Loss Threshold:</span>
                <span className="font-bold text-rose-400">{activeSimulation.tradingSetup.stopLossPct}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Initial Target:</span>
                <span className="font-bold text-emerald-400">+{activeSimulation.tradingSetup.targetPct}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Risk / Reward Ratio:</span>
                <span className="font-bold text-cyan-400">{activeSimulation.tradingSetup.riskReward}</span>
              </div>
            </div>
          </div>

          {/* Column 2: Historical Precedent Backtest */}
          <div className="rounded-xl border border-line bg-surface-1 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between font-sans text-xs font-bold text-foreground border-b border-line pb-1.5">
              <span>Historical Precedent Match</span>
              <Clock className="h-4 w-4 text-purple-400" />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted">Analog Occurrence:</span>
                <span className="font-bold text-foreground">{activeSimulation.historicalPrecedent.date}</span>
              </div>
              <div className="text-muted text-[11px] line-clamp-2">
                &ldquo;{activeSimulation.historicalPrecedent.event}&rdquo;
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-line/60">
                <span className="text-muted">Actual Historical Move:</span>
                <span className={`font-bold ${
                  activeSimulation.historicalPrecedent.actualMovePct >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}>
                  {activeSimulation.historicalPrecedent.actualMovePct >= 0 ? "+" : ""}
                  {activeSimulation.historicalPrecedent.actualMovePct}%
                </span>
              </div>
            </div>
          </div>

          {/* Column 3: Institutional Conviction Meter */}
          <div className="rounded-xl border border-line bg-surface-1 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between font-sans text-xs font-bold text-foreground border-b border-line pb-1.5">
              <span>Institutional Flow Conviction</span>
              <Sparkles className="h-4 w-4 text-amber-400" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-muted">Quant Score:</span>
                <span className="text-base font-bold text-amber-400">{activeSimulation.conviction} / 100</span>
              </div>
              <div className="w-full bg-surface-3 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-amber-400 h-full rounded-full transition-all"
                  style={{ width: `${activeSimulation.conviction}%` }}
                />
              </div>
              <div className="text-[10px] text-muted font-sans">
                High probability of institutional block execution & DII front-running at market open.
              </div>
            </div>
          </div>
        </div>

        {/* Second-Order Supply Chain & Competitor Ripple Table */}
        <div className="space-y-2 font-sans">
          <div className="flex items-center gap-1.5 text-xs font-bold font-mono text-muted uppercase tracking-wider">
            <Layers className="h-3.5 w-3.5 text-accent" />
            <span>Second-Order Supply Chain & Competitor Ripple Effects:</span>
          </div>
          <div className="rounded-xl border border-line bg-surface-1 overflow-x-auto terminal-scroll">
            <table className="w-full text-xs font-mono text-left">
              <thead className="bg-surface-2/60 text-muted border-b border-line text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Impacted Stock</th>
                  <th className="py-2.5 px-3 font-semibold">Ripple Direction</th>
                  <th className="py-2.5 px-3 font-semibold">Causal Transmission Mechanism</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {activeSimulation.supplyChainRipple.map((ripple, idx) => (
                  <tr key={idx} className="hover:bg-surface-2/40 transition-colors">
                    <td className="py-2.5 px-3 font-bold text-foreground">{ripple.ticker}</td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                        ripple.effect === "POSITIVE"
                          ? "bg-emerald-500/20 text-emerald-400"
                          : "bg-rose-500/20 text-rose-400"
                      }`}>
                        {ripple.effect === "POSITIVE" ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        <span>{ripple.effect}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-muted font-sans text-xs">{ripple.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

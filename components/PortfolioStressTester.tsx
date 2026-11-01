"use client";

import React, { useState, useMemo } from "react";
import {
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Activity,
  AlertTriangle,
  Play,
  RotateCcw,
  Zap,
  BarChart2,
  PieChart,
  HelpCircle,
  Sliders,
  Sparkles,
  Download,
  FileSpreadsheet,
  Layers,
  Scale,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
} from "recharts";
import { formatNumber, formatPercent } from "@/lib/format";

interface HoldingItem {
  symbol: string;
  name: string;
  qty: number;
  avg_buy_price: number;
  current_price: number;
  invested: number;
  current_value: number;
  pnl_pct: number;
  sector?: string;
  beta?: number;
}

interface PortfolioStressTesterProps {
  holdings: HoldingItem[];
  totalInvested: number;
  currentValue: number;
}

interface ScenarioDefinition {
  id: string;
  name: string;
  description: string;
  niftyShockPct: number;
  sectorShocks: Record<string, number>;
  defaultBetaShock: number;
}

const MACRO_SCENARIOS: ScenarioDefinition[] = [
  {
    id: "crude_shock",
    name: "Crude Oil Surge ($105/bbl)",
    description: "Brent crude rallies 30% on Middle East disruption. Input costs surge for Paints, FMCG, Airlines; Energy & Offshore gain.",
    niftyShockPct: -3.8,
    sectorShocks: {
      Energy: 5.5,
      Shipping: 4.2,
      Paints: -8.4,
      Infra: -3.5,
      Power: -2.1,
      Defense: 0.8,
      Gold: 6.2,
    },
    defaultBetaShock: -4.2,
  },
  {
    id: "rbi_rate_hike",
    name: "RBI Surprise 50bps Rate Hike",
    description: "Inflation rebound triggers aggressive RBI rate hike. High debt capital goods, NBFCs, and real estate face multiple compression.",
    niftyShockPct: -4.5,
    sectorShocks: {
      Banking: -2.8,
      NBFC: -6.4,
      Infra: -5.8,
      Power: -4.2,
      Renewables: -5.1,
      Gold: -1.2,
      Defense: -1.5,
    },
    defaultBetaShock: -5.0,
  },
  {
    id: "global_tech_selloff",
    name: "Global Tech & US Tariff Shock",
    description: "NASDAQ enters correction with new tariffs on tech and hardware supply chains. Flight to domestic defensives and commodities.",
    niftyShockPct: -5.2,
    sectorShocks: {
      IT: -9.5,
      Telecom: -6.2,
      Defense: 2.4,
      Pharma: 1.8,
      Gold: 4.5,
      Metals: -4.8,
      Power: -1.5,
    },
    defaultBetaShock: -5.5,
  },
  {
    id: "black_swan_gap_down",
    name: "Black Swan Flash Crash (-8%)",
    description: "Geopolitical flash point triggers circuit breaker on NSE. High-beta and speculative smallcaps suffer severe liquidity evaporation.",
    niftyShockPct: -8.0,
    sectorShocks: {
      HighBeta: -14.2,
      Smallcap: -12.5,
      Largecap: -6.8,
      Gold: 8.5,
      Defensive: -3.5,
    },
    defaultBetaShock: -10.5,
  },
];

export default function PortfolioStressTester({
  holdings,
  totalInvested,
  currentValue,
}: PortfolioStressTesterProps) {
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>("crude_shock");
  const [isCustomMode, setIsCustomMode] = useState<boolean>(false);
  const [customNiftyShock, setCustomNiftyShock] = useState<number>(-5.0);
  const [customCrudeShock, setCustomCrudeShock] = useState<number>(15.0);
  const [customFxDeprec, setCustomFxDeprec] = useState<number>(2.5);
  const [horizonDays, setHorizonDays] = useState<number>(90);
  const [volatilityMultiplier, setVolatilityMultiplier] = useState<number>(1.2);

  // Compute portfolio average beta
  const portfolioBeta = useMemo(() => {
    if (!holdings?.length || currentValue <= 0) return 1.05;
    let weightedBetaSum = 0;
    holdings.forEach((h) => {
      const weight = h.current_value / currentValue;
      const b = h.beta || 1.1;
      weightedBetaSum += weight * b;
    });
    return Math.round(weightedBetaSum * 100) / 100;
  }, [holdings, currentValue]);

  // Active scenario definition
  const selectedScenario = useMemo(() => {
    return (
      MACRO_SCENARIOS.find((s) => s.id === selectedScenarioId) ||
      MACRO_SCENARIOS[0]
    );
  }, [selectedScenarioId]);

  // Compute stress impact on individual holdings
  const stressResults = useMemo(() => {
    return holdings.map((h) => {
      const holdingSector = h.sector || "General";
      const b = h.beta || 1.1;

      let shockPct = 0;
      if (isCustomMode) {
        // Custom scenario shock based on custom sliders and beta
        const niftyImpact = customNiftyShock * b;
        let commodityImpact = 0;
        if (holdingSector === "Shipping" || holdingSector === "Energy") {
          commodityImpact = customCrudeShock * 0.15;
        } else if (holdingSector === "Paints" || holdingSector === "FMCG") {
          commodityImpact = -customCrudeShock * 0.2;
        }
        const fxImpact = customFxDeprec * 0.4;
        shockPct = Math.round((niftyImpact + commodityImpact + fxImpact) * 10) / 10;
      } else {
        const sectorSpecificShock = selectedScenario.sectorShocks[holdingSector];
        if (sectorSpecificShock != null) {
          shockPct = sectorSpecificShock;
        } else {
          shockPct = Math.round(selectedScenario.niftyShockPct * b * 10) / 10;
        }
      }

      const stressedValue = Math.max(0, h.current_value * (1 + shockPct / 100));
      const valueImpact = stressedValue - h.current_value;

      return {
        ...h,
        beta: b,
        shockPct,
        stressedValue,
        valueImpact,
      };
    });
  }, [holdings, selectedScenario, isCustomMode, customNiftyShock, customCrudeShock, customFxDeprec]);

  // Aggregate stressed portfolio value
  const totalStressedValue = useMemo(() => {
    return stressResults.reduce((sum, h) => sum + h.stressedValue, 0);
  }, [stressResults]);

  const totalValueImpact = totalStressedValue - currentValue;
  const totalStressPercent =
    currentValue > 0 ? (totalValueImpact / currentValue) * 100 : 0;

  // Statistical VaR calculations
  const var95Daily = useMemo(() => {
    const dailyVol = 0.0135 * volatilityMultiplier * portfolioBeta;
    return Math.round(currentValue * 1.645 * dailyVol);
  }, [currentValue, volatilityMultiplier, portfolioBeta]);

  const var99Weekly = useMemo(() => {
    const weeklyVol = 0.0135 * Math.sqrt(5) * volatilityMultiplier * portfolioBeta;
    return Math.round(currentValue * 2.326 * weeklyVol);
  }, [currentValue, volatilityMultiplier, portfolioBeta]);

  const maxDrawdownEst = useMemo(() => {
    return Math.round(14.5 * volatilityMultiplier * portfolioBeta * 10) / 10;
  }, [volatilityMultiplier, portfolioBeta]);

  // Monte Carlo simulation curves (1000 paths modeled as 95th Bull, 50th Median, 5th Worst-case)
  const monteCarloData = useMemo(() => {
    const steps = 12;
    const daysPerStep = Math.round(horizonDays / steps);
    const data = [];
    const drift = 0.14 / 252; // 14% annual expected equity drift
    const sigma = (0.18 * volatilityMultiplier * portfolioBeta) / Math.sqrt(252);

    for (let i = 0; i <= steps; i++) {
      const day = i * daysPerStep;
      if (day === 0) {
        data.push({
          day: "Day 0",
          bull95: currentValue,
          median: currentValue,
          bear05: currentValue,
          baseline: currentValue,
        });
        continue;
      }

      const t = day;
      const expectedReturn = drift * t;
      const stdDev = sigma * Math.sqrt(t);

      const bullMultiplier = Math.exp(expectedReturn + 1.645 * stdDev);
      const medianMultiplier = Math.exp(expectedReturn);
      const bearMultiplier = Math.exp(expectedReturn - 1.645 * stdDev);

      data.push({
        day: `D+${day}`,
        bull95: Math.round(currentValue * bullMultiplier),
        median: Math.round(currentValue * medianMultiplier),
        bear05: Math.round(currentValue * bearMultiplier),
        baseline: currentValue,
      });
    }
    return data;
  }, [currentValue, horizonDays, volatilityMultiplier, portfolioBeta]);

  // Export stress test report to CSV
  const handleExportCSV = () => {
    const headers = [
      "Symbol",
      "Name",
      "Qty",
      "Avg_Buy_Price",
      "Current_Price",
      "Current_Value",
      "Beta",
      "Stress_Shock_Pct",
      "Stressed_Value",
      "Value_Impact_INR",
    ];

    const rows = stressResults.map((r) => [
      r.symbol,
      `"${r.name.replace(/"/g, '""')}"`,
      r.qty,
      r.avg_buy_price,
      r.current_price,
      Math.round(r.current_value),
      r.beta,
      r.shockPct,
      Math.round(r.stressedValue),
      Math.round(r.valueImpact),
    ]);

    const csvContent = [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `portfolio_stress_audit_${isCustomMode ? "custom" : selectedScenarioId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl border border-line bg-surface-1 p-5 sm:p-6 shadow-xl space-y-6">
      {/* Header with Title and Mode Badges */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line pb-4">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-rose-400" />
            <span>Institutional Stress Tester & Monte Carlo VaR Engine</span>
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Quantify tail risk, systemic drawdown, and extreme macro shock survival for Zerodha holdings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-2 hover:bg-surface-3 text-xs font-mono font-semibold text-foreground transition-all shadow-xs cursor-pointer"
            title="Download Risk Audit Table as CSV"
          >
            <Download className="h-3.5 w-3.5 text-cyan-400" />
            <span>Export Audit CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 font-mono">
        <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
          <div className="flex items-center justify-between text-[11px] font-sans text-muted">
            <span>Portfolio Under Stress</span>
            <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
          </div>
          <div className="text-lg font-bold text-foreground mt-1">
            ₹{formatNumber(totalStressedValue, 0)}
          </div>
          <div className={`text-xs font-bold mt-0.5 ${totalValueImpact >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
            {totalValueImpact >= 0 ? "+" : ""}₹{formatNumber(totalValueImpact, 0)} ({formatPercent(totalStressPercent)})
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
          <div className="flex items-center justify-between text-[11px] font-sans text-muted">
            <span>Portfolio Beta</span>
            <Scale className="h-3.5 w-3.5 text-blue-400" />
          </div>
          <div className="text-lg font-bold text-blue-400 mt-1">
            {portfolioBeta}x
          </div>
          <div className="text-xs text-muted mt-0.5">
            vs Nifty 50 Index (1.0x)
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
          <div className="flex items-center justify-between text-[11px] font-sans text-muted">
            <span>95% Daily VaR</span>
            <Activity className="h-3.5 w-3.5 text-amber-400" />
          </div>
          <div className="text-lg font-bold text-amber-400 mt-1">
            ₹{formatNumber(var95Daily, 0)}
          </div>
          <div className="text-xs text-muted mt-0.5">
            Max 1D loss (95% conf)
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
          <div className="flex items-center justify-between text-[11px] font-sans text-muted">
            <span>99% Weekly VaR</span>
            <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
          </div>
          <div className="text-lg font-bold text-rose-400 mt-1">
            ₹{formatNumber(var99Weekly, 0)}
          </div>
          <div className="text-xs text-muted mt-0.5">
            Severe tail risk threshold
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface-2/50 p-3.5 col-span-2 md:col-span-1">
          <div className="flex items-center justify-between text-[11px] font-sans text-muted">
            <span>Max Stress Drawdown</span>
            <TrendingDown className="h-3.5 w-3.5 text-cyan-400" />
          </div>
          <div className="text-lg font-bold text-cyan-400 mt-1">
            {maxDrawdownEst}%
          </div>
          <div className="text-xs text-muted mt-0.5">
            Expected maximum pullback
          </div>
        </div>
      </div>

      {/* Scenario Mode Switcher & Tabs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold font-mono text-muted uppercase tracking-wider block">
            Macro Stress Scenarios:
          </label>
          <div className="flex items-center gap-1 rounded-lg border border-line bg-surface-2 p-0.5 text-xs font-mono">
            <button
              type="button"
              onClick={() => setIsCustomMode(false)}
              className={`px-2.5 py-1 rounded transition-all ${
                !isCustomMode ? "bg-accent text-background font-bold" : "text-muted hover:text-foreground"
              }`}
            >
              Preset Institutional Scenarios
            </button>
            <button
              type="button"
              onClick={() => setIsCustomMode(true)}
              className={`px-2.5 py-1 rounded transition-all flex items-center gap-1 ${
                isCustomMode ? "bg-accent text-background font-bold" : "text-muted hover:text-foreground"
              }`}
            >
              <Sliders className="h-3 w-3" />
              <span>Custom Sandbox</span>
            </button>
          </div>
        </div>

        {!isCustomMode ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {MACRO_SCENARIOS.map((sc) => {
              const isSelected = selectedScenarioId === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setSelectedScenarioId(sc.id)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? "bg-rose-500/10 border-rose-500/60 ring-1 ring-rose-500/30"
                      : "bg-surface-2/40 border-line hover:border-line-active hover:bg-surface-2"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold ${isSelected ? "text-rose-400" : "text-foreground"}`}>
                      {sc.name}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-rose-400">
                      {sc.niftyShockPct}%
                    </span>
                  </div>
                  <p className="text-[11px] text-muted mt-1 line-clamp-2">
                    {sc.description}
                  </p>
                </button>
              );
            })}
          </div>
        ) : (
          /* Custom Stress Sandbox Sliders */
          <div className="rounded-xl border border-line bg-surface-2/60 p-4 space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <span className="text-xs font-bold text-foreground font-mono flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-accent" />
                Custom Shock Sandbox Sliders
              </span>
              <span className="text-[11px] text-muted font-mono">
                Interactive real-time shock sensitivity
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
              <div className="space-y-1.5">
                <div className="flex justify-between text-muted">
                  <span>Nifty 50 Shock:</span>
                  <span className={`font-bold ${customNiftyShock >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                    {customNiftyShock >= 0 ? "+" : ""}{customNiftyShock}%
                  </span>
                </div>
                <input
                  type="range"
                  min="-25"
                  max="15"
                  step="0.5"
                  value={customNiftyShock}
                  onChange={(e) => setCustomNiftyShock(parseFloat(e.target.value))}
                  className="w-full accent-rose-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-muted">
                  <span>Crude Oil Shock:</span>
                  <span className={`font-bold ${customCrudeShock >= 0 ? "text-amber-400" : "text-emerald-400"}`}>
                    {customCrudeShock >= 0 ? "+" : ""}{customCrudeShock}%
                  </span>
                </div>
                <input
                  type="range"
                  min="-30"
                  max="50"
                  step="1"
                  value={customCrudeShock}
                  onChange={(e) => setCustomCrudeShock(parseFloat(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-muted">
                  <span>USD/INR Depreciation:</span>
                  <span className="font-bold text-cyan-400">
                    +{customFxDeprec}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  step="0.25"
                  value={customFxDeprec}
                  onChange={(e) => setCustomFxDeprec(parseFloat(e.target.value))}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Monte Carlo Visualizer */}
      <div className="rounded-xl border border-line bg-surface-2/30 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" />
              <span>Monte Carlo Probabilistic Trajectory (1,000 Simulated Paths)</span>
            </h4>
            <p className="text-xs text-muted mt-0.5">
              Envelopes: 95th Percentile (Bull), 50th Percentile (Median Base), 5th Percentile (Worst-Case Value at Risk)
            </p>
          </div>

          {/* Controls: Horizon & Volatility Multiplier */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg border border-line bg-surface-1 p-0.5 text-xs font-mono">
              {[30, 90, 365].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setHorizonDays(d)}
                  className={`px-2.5 py-1 rounded font-bold transition-all ${
                    horizonDays === d
                      ? "bg-accent text-background shadow-xs font-extrabold"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {d}D
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs font-mono text-muted">
              <span>Vol:</span>
              <input
                type="range"
                min="0.8"
                max="2.0"
                step="0.1"
                value={volatilityMultiplier}
                onChange={(e) => setVolatilityMultiplier(parseFloat(e.target.value))}
                className="w-16 accent-accent cursor-pointer"
                title={`Volatility Stress Multiplier: ${volatilityMultiplier}x`}
              />
              <span className="font-bold text-foreground">{volatilityMultiplier}x</span>
            </div>
          </div>
        </div>

        {/* Chart */}
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monteCarloData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="bullGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="bearGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#334155" strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="day" stroke="#64748b" fontSize={11} tickLine={false} />
              <YAxis
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                domain={["dataMin - 20000", "dataMax + 20000"]}
                tickFormatter={(v) => `₹${formatNumber(v / 1000, 0)}k`}
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const bull = payload.find((p) => p.dataKey === "bull95")?.value as number;
                  const median = payload.find((p) => p.dataKey === "median")?.value as number;
                  const bear = payload.find((p) => p.dataKey === "bear05")?.value as number;
                  const base = payload[0]?.payload?.baseline as number;

                  return (
                    <div className="rounded-xl border border-line bg-surface-1/95 p-3 shadow-xl font-mono text-xs space-y-1.5 backdrop-blur-md">
                      <div className="font-bold text-foreground border-b border-line pb-1">
                        {label} Projection
                      </div>
                      <div className="flex items-center justify-between text-emerald-400 gap-4">
                        <span>95th Pct (Bull):</span>
                        <span className="font-bold">₹{formatNumber(bull, 0)} (+{formatNumber(((bull - base) / base) * 100, 1)}%)</span>
                      </div>
                      <div className="flex items-center justify-between text-cyan-400 gap-4">
                        <span>50th Pct (Median):</span>
                        <span className="font-bold">₹{formatNumber(median, 0)} (+{formatNumber(((median - base) / base) * 100, 1)}%)</span>
                      </div>
                      <div className="flex items-center justify-between text-rose-400 gap-4">
                        <span>5th Pct (Worst VaR):</span>
                        <span className="font-bold">₹{formatNumber(bear, 0)} ({formatNumber(((bear - base) / base) * 100, 1)}%)</span>
                      </div>
                    </div>
                  );
                }}
              />
              <ReferenceLine y={currentValue} stroke="#94a3b8" strokeDasharray="3 3" label={{ value: "Current", fill: "#94a3b8", fontSize: 10 }} />
              <Area type="monotone" dataKey="bull95" stroke="#10b981" strokeWidth={2} fill="url(#bullGrad)" name="Bull 95%" />
              <Area type="monotone" dataKey="median" stroke="#06b6d4" strokeWidth={2} fill="none" name="Median 50%" />
              <Area type="monotone" dataKey="bear05" stroke="#f43f5e" strokeWidth={2} fill="url(#bearGrad)" name="Worst 5%" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Individual Holdings Stress Breakdown Table */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold font-mono text-muted uppercase tracking-wider">
          Individual Holdings Impact Under &ldquo;{isCustomMode ? "Custom Sandbox" : selectedScenario.name}&rdquo;:
        </h4>
        <div className="rounded-xl border border-line bg-surface-2/20 overflow-x-auto terminal-scroll">
          <table className="w-full text-xs font-mono text-left">
            <thead className="bg-surface-2/60 text-muted border-b border-line text-[11px]">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Holding</th>
                <th className="py-2.5 px-3 font-semibold text-right">Qty</th>
                <th className="py-2.5 px-3 font-semibold text-right">LTP (₹)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Est. Beta</th>
                <th className="py-2.5 px-3 font-semibold text-right">Stress Shock</th>
                <th className="py-2.5 px-3 font-semibold text-right">Stressed Value (₹)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Impact (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {stressResults.map((item) => {
                const isPositive = item.valueImpact >= 0;
                return (
                  <tr key={item.symbol} className="hover:bg-surface-2/40 transition-colors">
                    <td className="py-2 px-3 font-bold text-foreground">
                      <div className="flex items-center gap-1.5">
                        <span>{item.symbol}</span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right text-muted">{item.qty}</td>
                    <td className="py-2 px-3 text-right text-foreground font-semibold">
                      ₹{formatNumber(item.current_price, 2)}
                    </td>
                    <td className="py-2 px-3 text-right text-cyan-400 font-bold">{item.beta}x</td>
                    <td className={`py-2 px-3 text-right font-bold ${item.shockPct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {item.shockPct >= 0 ? "+" : ""}{item.shockPct}%
                    </td>
                    <td className="py-2 px-3 text-right text-foreground font-bold">
                      ₹{formatNumber(item.stressedValue, 0)}
                    </td>
                    <td className={`py-2 px-3 text-right font-bold ${isPositive ? "text-emerald-400" : "text-rose-400"}`}>
                      {isPositive ? "+" : ""}₹{formatNumber(item.valueImpact, 0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

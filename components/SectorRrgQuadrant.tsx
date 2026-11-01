"use client";

import React, { useState } from "react";
import { Compass, Info, Sparkles, TrendingUp, HelpCircle } from "lucide-react";

interface SectorRrgItem {
  id: string;
  name: string;
  rsRatio: number; // Relative Strength (X-axis, centered at 100)
  rsMomentum: number; // Momentum (Y-axis, centered at 100)
  oneDayChangePct: number;
  weight: number;
  leaderStock: string;
}

const DEFAULT_SECTOR_RRG: SectorRrgItem[] = [
  { id: "capital_goods", name: "Capital Goods & Infra", rsRatio: 104.2, rsMomentum: 103.5, oneDayChangePct: 1.84, weight: 14, leaderStock: "LT.NS" },
  { id: "defense", name: "Defense & Aerospace", rsRatio: 105.8, rsMomentum: 102.1, oneDayChangePct: 2.12, weight: 8, leaderStock: "BEL.NS" },
  { id: "power", name: "Power & Renewable", rsRatio: 102.4, rsMomentum: 101.8, oneDayChangePct: 1.45, weight: 10, leaderStock: "NTPC.NS" },
  { id: "pharma", name: "Pharma & Healthcare", rsRatio: 101.5, rsMomentum: 98.4, oneDayChangePct: -0.42, weight: 11, leaderStock: "SUNPHARMA.NS" },
  { id: "auto", name: "Automobile & EV", rsRatio: 103.1, rsMomentum: 97.9, oneDayChangePct: -0.85, weight: 12, leaderStock: "M&M.NS" },
  { id: "it", name: "IT & Software", rsRatio: 96.8, rsMomentum: 97.2, oneDayChangePct: -1.24, weight: 16, leaderStock: "TCS.NS" },
  { id: "fmcg", name: "FMCG & Consumption", rsRatio: 97.5, rsMomentum: 98.1, oneDayChangePct: -0.32, weight: 9, leaderStock: "ITC.NS" },
  { id: "banking", name: "Banking & Financials", rsRatio: 98.2, rsMomentum: 102.4, oneDayChangePct: 0.95, weight: 28, leaderStock: "HDFCBANK.NS" },
  { id: "metals", name: "Metals & Mining", rsRatio: 97.9, rsMomentum: 103.1, oneDayChangePct: 1.62, weight: 7, leaderStock: "TATASTEEL.NS" },
];

export function SectorRrgQuadrant({
  onSelectSector,
}: {
  onSelectSector?: (sectorName: string) => void;
}) {
  const [sectors] = useState<SectorRrgItem[]>(DEFAULT_SECTOR_RRG);
  const [selectedSector, setSelectedSector] = useState<SectorRrgItem | null>(DEFAULT_SECTOR_RRG[0]);

  // Dimensions of SVG coordinate box
  const minX = 94;
  const maxX = 108;
  const minY = 94;
  const maxY = 106;

  const toSvgX = (rsRatio: number) => {
    return ((rsRatio - minX) / (maxX - minX)) * 560 + 20;
  };

  const toSvgY = (rsMomentum: number) => {
    // Invert Y for SVG coordinates
    return 380 - ((rsMomentum - minY) / (maxY - minY)) * 340 - 20;
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xl relative overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-indigo-500/15 text-indigo-400">
              <Compass className="h-4 w-4" />
            </span>
            <h3 className="text-base sm:text-lg font-bold text-foreground">
              Institutional Relative Rotation Graph (RRG)
            </h3>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              SECTOR ROTATION QUADRANTS
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Track institutional capital flows: Sectors rotate clockwise from <strong>Improving ➔ Leading ➔ Weakening ➔ Lagging</strong>.
          </p>
        </div>
      </div>

      {/* Main Layout */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: 4-Quadrant Visual Canvas (8 Cols) */}
        <div className="lg:col-span-8 bg-[#0b1120] rounded-xl border border-border p-4 relative overflow-hidden">
          <svg className="w-full h-80 sm:h-96 overflow-visible" viewBox="0 0 600 400">
            {/* Center Axis Grid (RS 100, Mom 100) */}
            <line x1="300" y1="20" x2="300" y2="380" stroke="#334155" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="20" y1="200" x2="580" y2="200" stroke="#334155" strokeWidth="1.5" strokeDasharray="4 4" />

            {/* Quadrant Background Watermarks */}
            {/* Top-Right: LEADING */}
            <rect x="300" y="20" width="280" height="180" fill="#10b981" fillOpacity="0.04" />
            <text x="560" y="50" fill="#10b981" fontSize="13" fontWeight="bold" textAnchor="end" opacity="0.6">
              🟢 LEADING (High RS, High Mom)
            </text>

            {/* Bottom-Right: WEAKENING */}
            <rect x="300" y="200" width="280" height="180" fill="#f59e0b" fillOpacity="0.04" />
            <text x="560" y="370" fill="#f59e0b" fontSize="13" fontWeight="bold" textAnchor="end" opacity="0.6">
              🟡 WEAKENING (High RS, Fading Mom)
            </text>

            {/* Bottom-Left: LAGGING */}
            <rect x="20" y="200" width="280" height="180" fill="#f43f5e" fillOpacity="0.04" />
            <text x="40" y="370" fill="#f43f5e" fontSize="13" fontWeight="bold" textAnchor="start" opacity="0.6">
              🔴 LAGGING (Low RS, Low Mom)
            </text>

            {/* Top-Left: IMPROVING */}
            <rect x="20" y="20" width="280" height="180" fill="#38bdf8" fillOpacity="0.04" />
            <text x="40" y="50" fill="#38bdf8" fontSize="13" fontWeight="bold" textAnchor="start" opacity="0.6">
              🔵 IMPROVING (Bottoming, Rising Mom)
            </text>

            {/* Center Benchmark Point: Nifty 50 */}
            <circle cx="300" cy="200" r="5" fill="#94a3b8" />
            <text x="308" y="215" fill="#94a3b8" fontSize="11" fontFamily="monospace" fontWeight="bold">
              NIFTY 50 (100, 100)
            </text>

            {/* Sector Plot Bubbles */}
            {sectors.map((s) => {
              const cx = toSvgX(s.rsRatio);
              const cy = toSvgY(s.rsMomentum);
              const isSelected = selectedSector?.id === s.id;
              const isLeading = s.rsRatio >= 100 && s.rsMomentum >= 100;
              const isWeakening = s.rsRatio >= 100 && s.rsMomentum < 100;
              const isLagging = s.rsRatio < 100 && s.rsMomentum < 100;
              const bubbleColor = isLeading
                ? "#10b981"
                : isWeakening
                ? "#f59e0b"
                : isLagging
                ? "#f43f5e"
                : "#38bdf8";

              return (
                <g
                  key={s.id}
                  className="cursor-pointer transition-all"
                  onClick={() => {
                    setSelectedSector(s);
                    onSelectSector?.(s.name);
                  }}
                >
                  {/* Outer Pulsing Glow if selected */}
                  {isSelected && (
                    <circle cx={cx} cy={cy} r="18" fill={bubbleColor} fillOpacity="0.25" className="animate-pulse" />
                  )}

                  {/* Main Bubble */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 11 : 8}
                    fill={bubbleColor}
                    stroke="#ffffff"
                    strokeWidth={isSelected ? "2" : "1"}
                  />

                  {/* Label */}
                  <text
                    x={cx + 12}
                    y={cy + 4}
                    fill="#e2e8f0"
                    fontSize="11"
                    fontWeight={isSelected ? "bold" : "normal"}
                    fontFamily="sans-serif"
                  >
                    {s.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Right: Selected Sector Telemetry Inspector (4 Cols) */}
        <div className="lg:col-span-4 space-y-4">
          {selectedSector ? (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3.5 shadow-md">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-bold">
                  Sector Rotation Telemetry
                </span>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                    selectedSector.rsRatio >= 100 && selectedSector.rsMomentum >= 100
                      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                      : selectedSector.rsRatio >= 100
                      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                      : selectedSector.rsMomentum >= 100
                      ? "bg-sky-500/15 text-sky-400 border-sky-500/30"
                      : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                  }`}
                >
                  {selectedSector.rsRatio >= 100 && selectedSector.rsMomentum >= 100
                    ? "LEADING"
                    : selectedSector.rsRatio >= 100
                    ? "WEAKENING"
                    : selectedSector.rsMomentum >= 100
                    ? "IMPROVING"
                    : "LAGGING"}
                </span>
              </div>

              <div>
                <h4 className="text-base font-bold text-foreground">{selectedSector.name}</h4>
                <div className="text-xs text-muted-foreground mt-0.5">
                  Benchmark Weight: <strong className="text-foreground">{selectedSector.weight}%</strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="rounded-lg bg-muted/30 border border-border p-2.5">
                  <div className="text-[10px] text-muted-foreground">RS-Ratio</div>
                  <div className="text-sm font-bold text-foreground mt-0.5">{selectedSector.rsRatio}</div>
                </div>
                <div className="rounded-lg bg-muted/30 border border-border p-2.5">
                  <div className="text-[10px] text-muted-foreground">RS-Momentum</div>
                  <div className="text-sm font-bold text-foreground mt-0.5">{selectedSector.rsMomentum}</div>
                </div>
              </div>

              <div className="rounded-lg bg-surface-2/40 border border-border p-3 space-y-1">
                <span className="text-[10px] text-muted-foreground block font-mono">Sector Leader Heavyweight:</span>
                <div className="text-xs font-mono font-bold text-emerald-400">
                  {selectedSector.leaderStock}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-muted-foreground italic text-center p-6 border rounded-xl">
              Click any sector bubble on the graph to inspect its rotational momentum.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

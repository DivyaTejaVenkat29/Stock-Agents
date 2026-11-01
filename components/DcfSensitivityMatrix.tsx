"use client";

import React, { useState, useMemo } from "react";
import { Sliders, Sparkles, TrendingUp, ShieldCheck, HelpCircle } from "lucide-react";

interface DcfSensitivityMatrixProps {
  initialSymbol?: string;
  initialCmp?: number;
  initialFcfPerShare?: number;
  initialGrowthRate?: number;
}

export function DcfSensitivityMatrix({
  initialSymbol = "APARINDS.NS",
  initialCmp = 9450,
  initialFcfPerShare = 320,
  initialGrowthRate = 18,
}: DcfSensitivityMatrixProps) {
  const [symbol, setSymbol] = useState(initialSymbol);
  const [cmp, setCmp] = useState(initialCmp);
  const [fcfPerShare, setFcfPerShare] = useState(initialFcfPerShare);
  const [growthRate5Y, setGrowthRate5Y] = useState(initialGrowthRate);
  const [terminalGrowthRates] = useState<number[]>([3.0, 4.0, 5.0, 6.0, 7.0]);
  const [waccRates] = useState<number[]>([10.0, 11.0, 12.0, 13.0, 14.0, 15.0]);

  // Compute 2-stage DCF Intrinsic Value
  const computeDcf = (waccPct: number, terminalGrowthPct: number): number => {
    const wacc = waccPct / 100;
    const gTerminal = terminalGrowthPct / 100;
    const g5 = growthRate5Y / 100;

    if (wacc <= gTerminal) return 0;

    let pvFcf = 0;
    let currentFcf = fcfPerShare;

    // Stage 1: 5 Years High Growth
    for (let t = 1; t <= 5; t++) {
      currentFcf *= 1 + g5;
      pvFcf += currentFcf / Math.pow(1 + wacc, t);
    }

    // Stage 2: Terminal Value
    const terminalFcf = currentFcf * (1 + gTerminal);
    const terminalValue = terminalFcf / (wacc - gTerminal);
    const pvTerminal = terminalValue / Math.pow(1 + wacc, 5);

    const fairValue = pvFcf + pvTerminal;
    return Math.round(fairValue);
  };

  const matrix = useMemo(() => {
    return waccRates.map((w) => {
      return {
        wacc: w,
        values: terminalGrowthRates.map((g) => {
          const val = computeDcf(w, g);
          const diffPct = cmp > 0 ? ((val - cmp) / cmp) * 100 : 0;
          return {
            terminalGrowth: g,
            value: val,
            diffPct: Math.round(diffPct),
          };
        }),
      };
    });
  }, [waccRates, terminalGrowthRates, growthRate5Y, fcfPerShare, cmp]);

  return (
    <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xl relative overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400">
              <Sliders className="h-4 w-4" />
            </span>
            <h3 className="text-base sm:text-lg font-bold text-foreground">
              Institutional DCF Sensitivity Matrix & Fair Value Heatmap
            </h3>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30">
              WARREN BUFFETT / DAMODARAN MODEL
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Visualizing intrinsic equity value per share across varying Cost of Capital (WACC) and Terminal Growth assumptions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="text-right">
            <div className="text-[10px] font-mono text-muted-foreground uppercase">Current Market Price</div>
            <div className="text-sm font-bold font-mono text-emerald-400">₹{cmp.toLocaleString("en-IN")}</div>
          </div>
        </div>
      </div>

      {/* Interactive Parameter Sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-5 p-4 rounded-xl bg-muted/20 border border-border">
        <div>
          <div className="flex justify-between text-xs font-semibold text-foreground mb-1">
            <span>5-Year FCF CAGR:</span>
            <span className="font-mono text-emerald-400 font-bold">{growthRate5Y}%</span>
          </div>
          <input
            type="range"
            min="5"
            max="35"
            step="1"
            value={growthRate5Y}
            onChange={(e) => setGrowthRate5Y(Number(e.target.value))}
            className="w-full accent-emerald-500 h-1.5 rounded-lg cursor-pointer bg-muted"
          />
          <span className="text-[10px] text-muted-foreground">High growth compounding phase</span>
        </div>

        <div>
          <div className="flex justify-between text-xs font-semibold text-foreground mb-1">
            <span>Base FCF / Share:</span>
            <span className="font-mono text-cyan-400 font-bold">₹{fcfPerShare}</span>
          </div>
          <input
            type="range"
            min="20"
            max="1000"
            step="10"
            value={fcfPerShare}
            onChange={(e) => setFcfPerShare(Number(e.target.value))}
            className="w-full accent-cyan-500 h-1.5 rounded-lg cursor-pointer bg-muted"
          />
          <span className="text-[10px] text-muted-foreground">Annual Free Cash Flow per Share</span>
        </div>

        <div>
          <div className="flex justify-between text-xs font-semibold text-foreground mb-1">
            <span>Current Market Price (CMP):</span>
            <span className="font-mono text-amber-400 font-bold">₹{cmp}</span>
          </div>
          <input
            type="range"
            min="100"
            max="30000"
            step="50"
            value={cmp}
            onChange={(e) => setCmp(Number(e.target.value))}
            className="w-full accent-amber-500 h-1.5 rounded-lg cursor-pointer bg-muted"
          />
          <span className="text-[10px] text-muted-foreground">Reference market price for upside/downside</span>
        </div>
      </div>

      {/* Heatmap Matrix Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-xs text-center border-collapse">
          <thead>
            <tr className="bg-muted/40 border-b border-border">
              <th className="p-3 text-left font-mono text-[11px] text-muted-foreground uppercase">
                Discount Rate (WACC) ↓ \ Terminal Growth →
              </th>
              {terminalGrowthRates.map((g) => (
                <th key={g} className="p-3 font-mono font-bold text-foreground">
                  {g.toFixed(1)}%
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((row) => (
              <tr key={row.wacc} className="border-b border-border/50 hover:bg-muted/10 transition-colors">
                <td className="p-3 text-left font-mono font-bold text-foreground bg-muted/20 border-r border-border/50">
                  {row.wacc.toFixed(1)}% WACC
                </td>
                {row.values.map((col, idx) => {
                  const isUndervalued = col.diffPct >= 15;
                  const isFair = col.diffPct >= -10 && col.diffPct < 15;
                  const isOvervalued = col.diffPct < -10;

                  return (
                    <td
                      key={idx}
                      className={`p-3 font-mono transition-all ${
                        isUndervalued
                          ? "bg-emerald-500/15 text-emerald-400 font-bold border border-emerald-500/20"
                          : isFair
                          ? "bg-amber-500/10 text-amber-300 font-semibold border border-amber-500/20"
                          : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                      }`}
                    >
                      <div className="text-xs">₹{col.value.toLocaleString("en-IN")}</div>
                      <div className="text-[10px] opacity-80 mt-0.5">
                        {col.diffPct >= 0 ? `+${col.diffPct}%` : `${col.diffPct}%`}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Legend & Valuation Readout */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-emerald-500/20 border border-emerald-500/40 inline-block" />
            <span className="text-emerald-400 font-medium">&gt;+15% Margin of Safety (Deep Value)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-amber-500/20 border border-amber-500/40 inline-block" />
            <span className="text-amber-400 font-medium">Fair Value (-10% to +15%)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-rose-500/20 border border-rose-500/40 inline-block" />
            <span className="text-rose-400 font-medium">&lt;-10% Overvalued (Froth)</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-mono">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Base Case Implied Fair Value: <strong>₹{computeDcf(12.0, 5.0).toLocaleString("en-IN")}</strong></span>
        </div>
      </div>
    </div>
  );
}

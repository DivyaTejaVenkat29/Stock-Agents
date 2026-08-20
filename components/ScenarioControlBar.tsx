"use client";

import { Minus, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { SCENARIO_LABELS, SCENARIOS } from "@/components/Navbar";
import type { Scenario, ScenarioMode } from "@/lib/types";

interface ScenarioControlBarProps {
  scenario: ScenarioMode;
  effectiveScenario: Scenario;
  onScenarioChange: (scenario: ScenarioMode) => void;
}

export default function ScenarioControlBar({
  scenario,
  effectiveScenario,
  onScenarioChange,
}: ScenarioControlBarProps) {
  return (
    <div className="rounded-xl border border-border/80 bg-surface-1 p-3.5 sm:p-4 shadow-xs space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-border/50 pb-2.5">
        <div>
          <h2 className="text-xs sm:text-sm font-bold text-foreground tracking-tight flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-rev" />
            <span>Forecasting Scenario Model Engine</span>
          </h2>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Select statistical regression mode or let AI Auto-Tune select the optimal probability distribution
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-muted-foreground">Active Case:</span>
          <span className="rounded bg-rev/10 border border-rev/30 px-2 py-0.5 text-xs font-bold text-rev font-mono">
            {SCENARIO_LABELS[effectiveScenario]}
          </span>
        </div>
      </div>

      {/* Spacious 4-Segmented Scenario Buttons */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SCENARIOS.map(({ id, label, icon: Icon, hint }) => {
          const isActive = scenario === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onScenarioChange(id)}
              aria-pressed={isActive}
              className={`flex flex-col items-start p-3 rounded-lg border text-left transition-all relative group ${
                isActive
                  ? "border-rev bg-rev/10 text-foreground shadow-xs ring-1 ring-rev/40"
                  : "border-border bg-surface-2/40 text-muted-foreground hover:bg-surface-2 hover:border-border/80 hover:text-foreground"
              }`}
            >
              <div className="flex items-center gap-1.5 w-full justify-between">
                <span className="font-semibold text-xs flex items-center gap-1.5">
                  <Icon className={`h-3.5 w-3.5 ${isActive ? "text-rev" : "text-muted-foreground"}`} />
                  <span className={isActive ? "text-rev font-bold" : ""}>{label}</span>
                </span>
                {isActive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-rev animate-pulse" />
                )}
              </div>
              <span className="text-[10px] text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                {hint}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

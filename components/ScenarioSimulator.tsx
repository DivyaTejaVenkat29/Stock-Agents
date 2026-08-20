"use client";

import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { formatMoney } from "@/lib/format";
import type { SimulatorState, StockBundle, Scenario } from "@/lib/types";
import type { AdjustedPoint } from "@/lib/simulate";

interface ScenarioSimulatorProps {
  bundle: StockBundle;
  sim: SimulatorState;
  scenario: Scenario;
  adjustedPoints: AdjustedPoint[];
  onChange: (sim: SimulatorState) => void;
}

export default function ScenarioSimulator({
  bundle,
  sim,
  scenario,
  adjustedPoints,
  onChange,
}: ScenarioSimulatorProps) {
  const currency = bundle.stats.currency;
  const isDirty = sim.growthDelta !== 0 || sim.marginDelta !== 0;

  const totalRevenue = adjustedPoints.reduce(
    (sum, p) => sum + (p.revenue ? p.revenue[scenario] : 0),
    0,
  );
  const totalIncome = adjustedPoints.reduce(
    (sum, p) => sum + (p.netIncome ? p.netIncome[scenario] : 0),
    0,
  );

  return (
    <section aria-label="Scenario simulator" className="rounded-lg border border-line bg-surface-1 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <SlidersHorizontal className="h-4 w-4 text-secondary" aria-hidden />
          Scenario Simulator
        </h2>
        <button
          type="button"
          onClick={() => onChange({ growthDelta: 0, marginDelta: 0 })}
          disabled={!isDirty}
          className="flex items-center gap-1 rounded border border-line px-2 py-1 text-[11px] text-secondary transition-colors hover:text-foreground disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" aria-hidden />
          Reset
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <div className="mb-1 flex items-center justify-between text-xs">
            <label htmlFor="growth-delta" className="text-secondary">
              Extra revenue growth / quarter
            </label>
            <span className={`font-mono font-medium ${sim.growthDelta >= 0 ? "text-up" : "text-down"}`}>
              {sim.growthDelta >= 0 ? "+" : ""}
              {(sim.growthDelta * 100).toFixed(1)}%
            </span>
          </div>
          <input
            id="growth-delta"
            type="range"
            min={-10}
            max={10}
            step={0.5}
            value={sim.growthDelta * 100}
            onChange={(e) => onChange({ ...sim, growthDelta: Number(e.target.value) / 100 })}
            className="w-full accent-[var(--series-revenue)]"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs">
            <label htmlFor="margin-delta" className="text-secondary">
              Net-margin change (pp)
            </label>
            <span className={`font-mono font-medium ${sim.marginDelta >= 0 ? "text-up" : "text-down"}`}>
              {sim.marginDelta >= 0 ? "+" : ""}
              {sim.marginDelta.toFixed(1)}pp
            </span>
          </div>
          <input
            id="margin-delta"
            type="range"
            min={-10}
            max={10}
            step={0.5}
            value={sim.marginDelta}
            onChange={(e) => onChange({ ...sim, marginDelta: Number(e.target.value) })}
            className="w-full accent-[var(--series-income)]"
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-xs">
        <div>
          <div className="text-muted">Next 4Q revenue ({scenario})</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-foreground">
            {formatMoney(totalRevenue || null, currency)}
          </div>
        </div>
        <div>
          <div className="text-muted">Next 4Q net income ({scenario})</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-foreground">
            {formatMoney(totalIncome || null, currency)}
          </div>
        </div>
      </div>
      {isDirty && (
        <p className="mt-2 text-[11px] text-muted">
          What-if adjustments are applied on top of the model baseline across all charts and metrics.
        </p>
      )}
    </section>
  );
}

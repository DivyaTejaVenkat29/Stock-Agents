import type {
  ForecastPoint,
  ScenarioValues,
  SimulatorState,
  StockBundle,
} from "./types";

export interface AdjustedPoint extends Omit<ForecastPoint, "revenue" | "netIncome" | "eps"> {
  revenue?: ScenarioValues;
  netIncome?: ScenarioValues;
  eps?: ScenarioValues;
}

function scale(values: ScenarioValues, factor: number): ScenarioValues {
  return {
    base: values.base * factor,
    lower: values.lower * factor,
    upper: values.upper * factor,
    optimistic: values.optimistic * factor,
    pessimistic: values.pessimistic * factor,
  };
}

function shift(values: ScenarioValues, amount: number): ScenarioValues {
  return {
    base: values.base + amount,
    lower: values.lower + amount,
    upper: values.upper + amount,
    optimistic: values.optimistic + amount,
    pessimistic: values.pessimistic + amount,
  };
}

/**
 * Apply the interactive what-if sliders on top of the model forecast:
 * - growthDelta compounds extra revenue growth each forecast quarter;
 * - marginDelta (percentage points) converts adjusted revenue into extra net income.
 */
export function applySimulator(
  bundle: StockBundle,
  sim: SimulatorState,
): AdjustedPoint[] {
  const points = bundle.forecast.points ?? [];
  const shares = bundle.stats.sharesOutstanding;

  return points.map((point, k) => {
    const growthFactor = Math.pow(1 + sim.growthDelta, k + 1);
    const revenue = point.revenue ? scale(point.revenue, growthFactor) : undefined;

    let netIncome = point.netIncome;
    if (netIncome && point.revenue) {
      const revenueUplift = point.revenue.base * (growthFactor - 1);
      const marginUplift = revenue ? revenue.base * (sim.marginDelta / 100) : 0;
      // Extra revenue flows through at the modeled margin, plus the margin delta.
      const margin = point.revenue.base !== 0 ? netIncome.base / point.revenue.base : 0;
      netIncome = shift(netIncome, revenueUplift * margin + marginUplift);
    } else if (netIncome && sim.marginDelta !== 0) {
      netIncome = scale(netIncome, 1 + sim.marginDelta / 100);
    }

    const eps =
      netIncome && shares
        ? scale(netIncome, 1 / shares)
        : point.eps;

    return { ...point, revenue, netIncome, eps };
  });
}

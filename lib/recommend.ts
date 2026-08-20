import type { NewsBundle, Scenario, StockBundle } from "./types";

export interface Signal {
  label: string;
  direction: 1 | 0 | -1;
}

export interface Recommendation {
  scenario: Scenario;
  signals: Signal[];
  score: number;
}

/**
 * Pick the most likely scenario from observable evidence:
 * recent earnings surprises, live news sentiment, year-over-year revenue
 * growth, and whether analyst consensus sits above or below the trend model.
 */
export function recommendScenario(
  bundle: StockBundle | null,
  news: NewsBundle | null,
): Recommendation | null {
  if (!bundle || !bundle.forecast.available) return null;
  const signals: Signal[] = [];

  const surprises = bundle.earningsHistory
    .filter((r) => r.surprisePercent != null)
    .slice(-4);
  if (surprises.length >= 2) {
    const avg =
      surprises.reduce((s, r) => s + (r.surprisePercent as number), 0) / surprises.length;
    signals.push({
      label:
        avg > 1
          ? `EPS beat estimates in recent quarters (avg +${avg.toFixed(1)}%)`
          : avg < -1
            ? `EPS missed estimates in recent quarters (avg ${avg.toFixed(1)}%)`
            : "EPS roughly in line with estimates recently",
      direction: avg > 1 ? 1 : avg < -1 ? -1 : 0,
    });
  }

  const timeline = news?.quarterTimeline;
  const nonEmpty = timeline?.buckets.filter((b) => b.count > 0) ?? [];
  if (timeline && nonEmpty.length > 0) {
    const q = timeline.quarterScore;
    signals.push({
      label:
        q > 0.1
          ? `News over the last quarter is positive (avg +${q})`
          : q < -0.1
            ? `News over the last quarter is negative (avg ${q})`
            : `News over the last quarter is neutral (avg ${q})`,
      direction: q > 0.1 ? 1 : q < -0.1 ? -1 : 0,
    });
    if (timeline.trend !== "insufficient" && nonEmpty.length >= 2) {
      const first = nonEmpty[0];
      const last = nonEmpty[nonEmpty.length - 1];
      const arc = `${first.label} ${first.avgScore} → ${last.label} ${last.avgScore}`;
      signals.push({
        label:
          timeline.trend === "improving"
            ? `News sentiment improving through the quarter (${arc})`
            : timeline.trend === "worsening"
              ? `News sentiment worsening through the quarter (${arc})`
              : `News sentiment steady through the quarter (${arc})`,
        direction: timeline.trend === "improving" ? 1 : timeline.trend === "worsening" ? -1 : 0,
      });
    }
  } else if (news && news.articleCount > 0) {
    const s = news.overallSentiment.score;
    signals.push({
      label:
        s > 0.1
          ? `Recent news sentiment is positive (+${s})`
          : s < -0.1
            ? `Recent news sentiment is negative (${s})`
            : `Recent news sentiment is neutral (${s})`,
      direction: s > 0.1 ? 1 : s < -0.1 ? -1 : 0,
    });
  }

  const priceMove = bundle.stats.quarterPriceChangePercent;
  if (priceMove != null) {
    signals.push({
      label:
        priceMove > 5
          ? `Stock price up +${priceMove.toFixed(1)}% over the last quarter`
          : priceMove < -5
            ? `Stock price down ${priceMove.toFixed(1)}% over the last quarter`
            : `Stock price roughly flat over the last quarter (${priceMove >= 0 ? "+" : ""}${priceMove.toFixed(1)}%)`,
      direction: priceMove > 5 ? 1 : priceMove < -5 ? -1 : 0,
    });
  }

  const growth = bundle.stats.revenueGrowth;
  if (growth != null) {
    signals.push({
      label:
        growth > 0.05
          ? `Revenue growing +${(growth * 100).toFixed(1)}% year-over-year`
          : growth < 0
            ? `Revenue shrinking ${(growth * 100).toFixed(1)}% year-over-year`
            : `Revenue roughly flat year-over-year (+${(growth * 100).toFixed(1)}%)`,
      direction: growth > 0.05 ? 1 : growth < 0 ? -1 : 0,
    });
  }

  const modelRev = bundle.forecast.points?.[0]?.revenue?.base;
  const analystRev = bundle.analyst.revenueEstimateAvg;
  if (modelRev && analystRev) {
    const diff = (analystRev - modelRev) / Math.abs(modelRev);
    signals.push({
      label:
        diff > 0.03
          ? "Analyst consensus sits above the trend model"
          : diff < -0.03
            ? "Analyst consensus sits below the trend model"
            : "Analyst consensus roughly matches the trend model",
      direction: diff > 0.03 ? 1 : diff < -0.03 ? -1 : 0,
    });
  }

  const score = signals.reduce((sum, s) => sum + s.direction, 0);
  const scenario: Scenario = score >= 2 ? "optimistic" : score <= -2 ? "pessimistic" : "base";
  return { scenario, signals, score };
}

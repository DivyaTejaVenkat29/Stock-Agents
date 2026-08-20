"use client";

import { motion } from "framer-motion";
import { BadgeDollarSign, Gauge, LineChart, PiggyBank } from "lucide-react";
import { formatMoney, formatNumber, formatPercent } from "@/lib/format";
import type { Scenario, StockBundle } from "@/lib/types";
import type { AdjustedPoint } from "@/lib/simulate";

interface MetricCardsProps {
  bundle: StockBundle;
  scenario: Scenario;
  adjustedPoints: AdjustedPoint[];
}

function pickScenario(
  values: { base: number; optimistic: number; pessimistic: number } | undefined,
  scenario: Scenario,
): number | null {
  if (!values) return null;
  return values[scenario];
}

export default function MetricCards({ bundle, scenario, adjustedPoints }: MetricCardsProps) {
  const { stats, forecast } = bundle;
  const currency = stats.currency;
  const next = adjustedPoints.find((p) => p.isForecast);

  const expectedRevenue = pickScenario(next?.revenue, scenario);
  const expectedIncome = pickScenario(next?.netIncome, scenario);
  const expectedEps = pickScenario(next?.eps, scenario);
  const confidence = forecast.summary?.confidenceScore ?? null;

  const lastActual = [...bundle.quarters].reverse().find((q) => q.revenue != null);
  const revDelta =
    expectedRevenue != null && lastActual?.revenue
      ? ((expectedRevenue - lastActual.revenue) / Math.abs(lastActual.revenue)) * 100
      : null;
  const incDelta =
    expectedIncome != null && lastActual?.netIncome
      ? ((expectedIncome - lastActual.netIncome) / Math.abs(lastActual.netIncome)) * 100
      : null;

  const cards = [
    {
      icon: BadgeDollarSign,
      label: `Expected Revenue · ${next?.label ?? "next qtr"}`,
      value: formatMoney(expectedRevenue, currency),
      delta: revDelta,
      deltaLabel: "vs last reported quarter",
    },
    {
      icon: PiggyBank,
      label: `Expected Net Profit · ${next?.label ?? "next qtr"}`,
      value: formatMoney(expectedIncome, currency),
      delta: incDelta,
      deltaLabel: "vs last reported quarter",
    },
    {
      icon: LineChart,
      label: "Expected EPS",
      value:
        expectedEps != null
          ? formatNumber(expectedEps)
          : formatNumber(stats.forwardEps),
      delta: null,
      deltaLabel:
        expectedEps != null ? "model estimate" : "analyst forward EPS (model n/a)",
    },
    {
      icon: Gauge,
      label: "Model Confidence",
      value: confidence != null ? `${formatNumber(confidence, 1)}%` : "—",
      delta: forecast.summary?.revenueAccuracyPct != null ? forecast.summary.revenueAccuracyPct : null,
      deltaLabel:
        forecast.summary?.revenueAccuracyPct != null
          ? "cross-check accuracy score"
          : `fit on ${forecast.summary?.historyQuarters ?? 0} quarters of history`,
    },
  ];

  return (
    <section aria-label="Key forecast metrics" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card, i) => (
        <motion.div
          key={card.label}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.05, duration: 0.25 }}
          className="rounded-lg border border-line bg-surface-1 p-4"
        >
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-muted">
            <card.icon className="h-3.5 w-3.5" aria-hidden />
            {card.label}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-foreground">
            {card.value}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-secondary">
            {card.delta != null && (
              <span
                className={`rounded px-1.5 py-0.5 font-mono font-medium ${
                  card.delta >= 0 ? "bg-up/10 text-up" : "bg-down/10 text-down"
                }`}
              >
                {formatPercent(card.delta, 1)}
              </span>
            )}
            <span>{card.deltaLabel}</span>
          </div>
        </motion.div>
      ))}
    </section>
  );
}

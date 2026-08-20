"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, ShieldCheck, HelpCircle, ChevronDown, ChevronUp, Cpu, Trophy, Download } from "lucide-react";
import { formatMoney, formatNumber } from "@/lib/format";
import { exportForecastToCSV } from "@/lib/export";
import type { StockBundle } from "@/lib/types";

interface CrossCheckPanelProps {
  bundle: StockBundle;
}

export default function CrossCheckPanel({ bundle }: CrossCheckPanelProps) {
  const [showTable, setShowTable] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const { forecast, stats } = bundle;
  const currency = stats.currency;

  if (!forecast.available || !forecast.summary) return null;

  const summary = forecast.summary;
  const validation = summary.latestQuarterValidation;
  const historical = forecast.historicalFitted || [];
  const evaluatedModels = summary.revenueEvaluatedModels || [];

  const revVal = validation?.revenue;
  const incVal = validation?.netIncome;
  const periodLabel = validation?.period || bundle.quarters.at(-1)?.label || "Latest Quarter";

  const getBadgeStyle = (errorPct: number | undefined | null) => {
    if (errorPct == null) return "bg-surface-2 text-muted";
    if (errorPct <= 5.0) return "bg-up/10 text-up border-up/20";
    if (errorPct <= 15.0) return "bg-amber-500/10 text-amber-400 border-amber-500/20";
    return "bg-down/10 text-down border-down/20";
  };

  return (
    <section aria-label="Model Accuracy and Forecast Cross-Check" className="rounded-lg border border-line bg-surface-1 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-up" aria-hidden />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                Forecast Cross-Check & Adaptive Model Tuning
              </h2>
              {summary.revenueModel && (
                <span className="flex items-center gap-1 rounded bg-up/10 border border-up/30 px-2 py-0.5 text-[11px] font-mono font-medium text-up">
                  <Trophy className="h-3 w-3" />
                  Auto-Tuned: {summary.revenueModel}
                </span>
              )}
            </div>
            <p className="text-xs text-muted">
              5 candidate ML models evaluated via Time-Series Cross-Validation to auto-tune the best predictor
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportForecastToCSV(bundle)}
            title="Download full forecast and cross-check report as CSV"
            className="flex items-center gap-1.5 rounded-md border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-secondary hover:text-foreground transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            aria-expanded={showTable}
            className="flex items-center gap-1.5 rounded-md border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-secondary hover:text-foreground transition-colors"
          >
            {showTable ? "Hide Tuning & History" : "View Model Tuning & Cross-Check"}
            {showTable ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            aria-pressed={showHelp}
            aria-label="Explain cross-check and model tuning"
            className="rounded-md border border-line bg-surface-2 p-1.5 text-secondary hover:text-foreground transition-colors"
          >
            <HelpCircle className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      {showHelp && (
        <div className="mt-3 rounded-md border border-line bg-surface-2/60 p-3 text-xs leading-relaxed text-secondary">
          <p className="mb-1.5 font-semibold text-foreground">How Model Auto-Tuning Works:</p>
          <ul className="space-y-1 pl-4 list-disc">
            <li>
              <strong className="text-foreground">Automated Model Selection:</strong> Evaluates 5 ML candidate architectures (Linear Trend, Polynomial Degree 2, Exponential Growth, Ridge L2 Regularized, Huber Robust Outlier Resistant).
            </li>
            <li>
              <strong className="text-foreground">Time-Series Cross-Validation:</strong> Measures Out-of-Sample CV MAPE on historical quarters to prevent overfitting and select the model with lowest prediction error.
            </li>
            <li>
              <strong className="text-foreground">Latest Quarter Validation:</strong> Blind backtest predicting the latest published quarter (<span className="font-mono">{periodLabel}</span>) to verify accuracy against original reported results.
            </li>
          </ul>
        </div>
      )}

      {/* Grid of Cross-Check Validation & Tuning Highlights */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Out-of-sample Revenue Cross-Check */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-md border border-line bg-surface-2/40 p-3"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted flex items-center justify-between">
            <span>Latest Qtr Rev Cross-Check</span>
            <span className="font-mono text-[10px] text-muted">{periodLabel}</span>
          </div>
          {revVal ? (
            <div className="mt-2 space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted">Actual:</span>
                <span className="font-mono text-foreground font-medium">{formatMoney(revVal.actual, currency)}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted">Predicted:</span>
                <span className="font-mono text-secondary">{formatMoney(revVal.predicted, currency)}</span>
              </div>
              <div className="pt-1.5 flex items-center justify-between text-xs border-t border-line/50">
                <span className="text-muted">Backtest Error:</span>
                <span className={`font-mono text-xs px-1.5 py-0.5 rounded border font-medium ${getBadgeStyle(revVal.errorPct)}`}>
                  {formatNumber(revVal.errorPct, 1)}% diff
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-2 text-xs text-muted font-mono">Insufficient history</div>
          )}
        </motion.div>

        {/* Out-of-sample Net Income Cross-Check */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="rounded-md border border-line bg-surface-2/40 p-3"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted flex items-center justify-between">
            <span>Latest Qtr Profit Cross-Check</span>
            <span className="font-mono text-[10px] text-muted">{periodLabel}</span>
          </div>
          {incVal ? (
            <div className="mt-2 space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted">Actual:</span>
                <span className="font-mono text-foreground font-medium">{formatMoney(incVal.actual, currency)}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted">Predicted:</span>
                <span className="font-mono text-secondary">{formatMoney(incVal.predicted, currency)}</span>
              </div>
              <div className="pt-1.5 flex items-center justify-between text-xs border-t border-line/50">
                <span className="text-muted">Backtest Error:</span>
                <span className={`font-mono text-xs px-1.5 py-0.5 rounded border font-medium ${getBadgeStyle(incVal.errorPct)}`}>
                  {formatNumber(incVal.errorPct, 1)}% diff
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-2 text-xs text-muted font-mono">Insufficient history</div>
          )}
        </motion.div>

        {/* Revenue Historical Accuracy (100 - MAPE) & Selected Model */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-md border border-line bg-surface-2/40 p-3"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted flex items-center justify-between">
            <span>Tuned Revenue Model</span>
            <span className="font-mono text-[10px] text-up font-semibold">{summary.revenueModel ?? "Auto"}</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono text-xl font-bold text-foreground">
              {summary.revenueAccuracyPct != null ? `${formatNumber(summary.revenueAccuracyPct, 1)}%` : "—"}
            </span>
            <span className="text-xs text-muted font-mono">Accuracy Fit</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-secondary">
            <span>MAPE: {summary.revenueMape != null ? `${formatNumber(summary.revenueMape, 1)}%` : "—"}</span>
            <span>R²: {summary.revenueR2 != null ? formatNumber(summary.revenueR2, 2) : "—"}</span>
          </div>
        </motion.div>

        {/* Net Income Historical Accuracy & Selected Model */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="rounded-md border border-line bg-surface-2/40 p-3"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted flex items-center justify-between">
            <span>Tuned Profit Model</span>
            <span className="font-mono text-[10px] text-up font-semibold">{summary.netIncomeModel ?? "Auto"}</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono text-xl font-bold text-foreground">
              {summary.netIncomeAccuracyPct != null ? `${formatNumber(summary.netIncomeAccuracyPct, 1)}%` : "—"}
            </span>
            <span className="text-xs text-muted font-mono">Accuracy Fit</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-secondary">
            <span>MAPE: {summary.netIncomeMape != null ? `${formatNumber(summary.netIncomeMape, 1)}%` : "—"}</span>
            <span>R²: {summary.netIncomeR2 != null ? formatNumber(summary.netIncomeR2, 2) : "—"}</span>
          </div>
        </motion.div>
      </div>

      {/* Model Selection Leaderboard & Historical Cross-Check */}
      {showTable && (
        <div className="mt-4 space-y-4">
          {evaluatedModels.length > 0 && (
            <div className="rounded-md border border-line bg-surface-2/30 p-3">
              <h3 className="mb-2 text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Cpu className="h-4 w-4 text-accent" />
                Auto-Tuned ML Model Leaderboard (Evaluated via Cross-Validation)
              </h3>
              <div className="overflow-x-auto terminal-scroll">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-muted font-medium">
                    <tr>
                      <th className="py-1.5 px-2 font-medium">Candidate ML Model</th>
                      <th className="py-1.5 px-2 font-medium">CV MAPE Error</th>
                      <th className="py-1.5 px-2 font-medium">R² Score</th>
                      <th className="py-1.5 px-2 font-medium">Auto-Tuning Status</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono divide-y divide-line/40">
                    {evaluatedModels.map((m) => (
                      <tr key={m.name} className={`hover:bg-surface-2/50 ${m.isSelected ? "bg-up/5 text-foreground font-semibold" : "text-secondary"}`}>
                        <td className="py-1.5 px-2 flex items-center gap-1.5">
                          {m.isSelected && <Trophy className="h-3.5 w-3.5 text-up shrink-0" />}
                          <span>{m.name}</span>
                        </td>
                        <td className="py-1.5 px-2">{m.cvMape}%</td>
                        <td className="py-1.5 px-2">{m.r2}</td>
                        <td className="py-1.5 px-2">
                          {m.isSelected ? (
                            <span className="px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold bg-up/20 text-up border border-up/30">
                              Selected Best Model
                            </span>
                          ) : (
                            <span className="text-muted text-[11px]">Evaluated</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {historical.length > 0 && (
            <div className="rounded-md border border-line bg-surface-2/30 p-3">
              <h3 className="mb-2 text-xs font-semibold text-foreground flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-up" />
                Quarterly Historical Results vs. Fitted Tuned Model Values
              </h3>
              <div className="max-h-60 overflow-auto terminal-scroll">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-surface-2 text-muted font-medium">
                    <tr>
                      <th className="py-1.5 px-2 font-medium">Quarter</th>
                      <th className="py-1.5 px-2 font-medium">Reported Revenue</th>
                      <th className="py-1.5 px-2 font-medium">Tuned Fitted Revenue</th>
                      <th className="py-1.5 px-2 font-medium">Rev Err %</th>
                      <th className="py-1.5 px-2 font-medium">Reported Profit</th>
                      <th className="py-1.5 px-2 font-medium">Tuned Fitted Profit</th>
                      <th className="py-1.5 px-2 font-medium">Profit Err %</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono divide-y divide-line/40">
                    {historical.map((item) => (
                      <tr key={item.period} className="hover:bg-surface-2/50 text-secondary">
                        <td className="py-1.5 px-2 font-medium text-foreground">{item.label}</td>
                        <td className="py-1.5 px-2 text-foreground">{formatMoney(item.actualRevenue, currency)}</td>
                        <td className="py-1.5 px-2">{formatMoney(item.fittedRevenue, currency)}</td>
                        <td className="py-1.5 px-2">
                          {item.revenueErrorPct != null ? (
                            <span className={`px-1 py-0.5 rounded text-[11px] font-medium border ${getBadgeStyle(item.revenueErrorPct)}`}>
                              {item.revenueErrorPct}%
                            </span>
                          ) : "—"}
                        </td>
                        <td className="py-1.5 px-2 text-foreground">{formatMoney(item.actualNetIncome, currency)}</td>
                        <td className="py-1.5 px-2">{formatMoney(item.fittedNetIncome, currency)}</td>
                        <td className="py-1.5 px-2">
                          {item.netIncomeErrorPct != null ? (
                            <span className={`px-1 py-0.5 rounded text-[11px] font-medium border ${getBadgeStyle(item.netIncomeErrorPct)}`}>
                              {item.netIncomeErrorPct}%
                            </span>
                          ) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

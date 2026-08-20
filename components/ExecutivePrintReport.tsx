"use client";

import { Printer, X, FileText, CheckCircle2 } from "lucide-react";
import { formatMoney, formatNumber, formatPercent } from "@/lib/format";
import type { NewsBundle, StockBundle } from "@/lib/types";

interface ExecutivePrintReportProps {
  bundle: StockBundle;
  news: NewsBundle | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function ExecutivePrintReport({ bundle, news, isOpen, onClose }: ExecutivePrintReportProps) {
  if (!isOpen) return null;

  const { symbol, stats, forecast, quarters } = bundle;
  const currency = stats.currency || "USD";
  const summary = forecast.summary;
  const historical = forecast.historicalFitted || [];
  const points = forecast.points || [];

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 overflow-y-auto backdrop-blur-sm">
      <div className="relative w-full max-w-4xl rounded-xl border border-line bg-surface-1 p-3.5 sm:p-6 shadow-2xl terminal-scroll max-h-[92vh] overflow-y-auto">
        {/* Screen Controls Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 sm:h-5 sm:w-5 text-rev shrink-0" />
            <h2 className="text-xs sm:text-sm font-semibold text-foreground truncate">
              Executive PDF Briefing Report — {symbol}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 rounded-md bg-rev px-3 sm:px-4 py-1.5 text-xs font-semibold text-background hover:bg-rev/90 transition-colors shadow"
            >
              <Printer className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-line bg-surface-2 p-1.5 text-secondary hover:text-foreground transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* PRINTABLE DOCUMENT BODY */}
        <div id="printable-briefing" className="space-y-6 text-foreground bg-white text-black p-6 rounded-lg print:p-0 print:shadow-none font-sans">
          {/* Document Header */}
          <div className="border-b-2 border-slate-900 pb-4 flex justify-between items-start">
            <div>
              <div className="text-xs uppercase tracking-widest text-slate-500 font-bold">Institutional Financial Briefing</div>
              <h1 className="text-3xl font-extrabold text-slate-900">{stats.shortName || symbol} ({symbol})</h1>
              <div className="text-sm text-slate-600 font-medium mt-0.5">
                Sector: {stats.sector || "N/A"} · Industry: {stats.industry || "N/A"}
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono text-2xl font-bold text-slate-900">{formatMoney(stats.lastPrice, currency)}</div>
              <div className="text-xs text-slate-500 font-medium">Market Cap: {formatMoney(stats.marketCap, currency, 1)}</div>
              <div className="text-xs text-slate-400 mt-1">{new Date().toLocaleDateString(undefined, { dateStyle: "medium" })}</div>
            </div>
          </div>

          {/* Executive Overview Cards */}
          <div className="grid grid-cols-4 gap-4 text-xs border border-slate-200 rounded-lg p-3 bg-slate-50">
            <div>
              <div className="text-slate-500 text-[11px]">Trailing P/E</div>
              <div className="font-mono text-sm font-bold text-slate-900">{formatNumber(stats.trailingPE, 1)}</div>
            </div>
            <div>
              <div className="text-slate-500 text-[11px]">Forward P/E</div>
              <div className="font-mono text-sm font-bold text-slate-900">{formatNumber(stats.forwardPE, 1)}</div>
            </div>
            <div>
              <div className="text-slate-500 text-[11px]">Analyst Target Price</div>
              <div className="font-mono text-sm font-bold text-slate-900">{formatMoney(stats.targetMeanPrice, currency)}</div>
            </div>
            <div>
              <div className="text-slate-500 text-[11px]">Model Fit Accuracy</div>
              <div className="font-mono text-sm font-bold text-emerald-700">{summary?.revenueAccuracyPct != null ? `${formatNumber(summary.revenueAccuracyPct, 1)}%` : "N/A"}</div>
            </div>
          </div>

          {/* Model Auto-Tuning Diagnostics */}
          <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 text-xs">
            <h3 className="font-bold text-slate-900 text-xs mb-1 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Machine Learning Model Tuning & Cross-Check Summary
            </h3>
            <div className="grid grid-cols-2 gap-4 text-slate-700 mt-2">
              <div>
                <span className="font-semibold text-slate-900">Selected Revenue Model:</span> {summary?.revenueModel || "Auto-Tuned ML"}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Selected Profit Model:</span> {summary?.netIncomeModel || "Auto-Tuned ML"}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Mean Absolute % Error (MAPE):</span> {summary?.revenueMape != null ? `${summary.revenueMape}%` : "N/A"}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Confidence Score:</span> {summary?.confidenceScore != null ? `${summary.confidenceScore}%` : "N/A"}
              </div>
            </div>
          </div>

          {/* Forward 4-Quarter Predictions */}
          <div>
            <h3 className="font-bold text-slate-900 text-sm mb-2">Forward 4-Quarter Machine Learning Projections</h3>
            <table className="w-full text-left text-xs border-collapse border border-slate-300">
              <thead className="bg-slate-800 text-white font-medium">
                <tr>
                  <th className="p-2 border border-slate-300">Forecast Quarter</th>
                  <th className="p-2 border border-slate-300">Projected Revenue</th>
                  <th className="p-2 border border-slate-300">80% Confidence Range</th>
                  <th className="p-2 border border-slate-300">Projected Net Profit</th>
                  <th className="p-2 border border-slate-300">Projected EPS</th>
                </tr>
              </thead>
              <tbody className="font-mono text-slate-800">
                {points.map((p) => {
                  const rev = p.revenue;
                  const inc = p.netIncome;
                  const eps = p.eps;
                  return (
                    <tr key={p.period} className="even:bg-slate-50">
                      <td className="p-2 border border-slate-300 font-bold">{p.label}</td>
                      <td className="p-2 border border-slate-300 font-bold">{formatMoney(rev?.base, currency)}</td>
                      <td className="p-2 border border-slate-300">{formatMoney(rev?.lower, currency)} – {formatMoney(rev?.upper, currency)}</td>
                      <td className="p-2 border border-slate-300">{formatMoney(inc?.base, currency)}</td>
                      <td className="p-2 border border-slate-300">{formatNumber(eps?.base, 2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Historical Cross-Check Verification Table */}
          <div>
            <h3 className="font-bold text-slate-900 text-sm mb-2">Historical Quarter-by-Quarter Model Verification</h3>
            <table className="w-full text-left text-xs border-collapse border border-slate-300">
              <thead className="bg-slate-100 text-slate-800 font-medium">
                <tr>
                  <th className="p-1.5 border border-slate-300">Quarter</th>
                  <th className="p-1.5 border border-slate-300">Reported Rev</th>
                  <th className="p-1.5 border border-slate-300">Fitted Rev</th>
                  <th className="p-1.5 border border-slate-300">Rev Error</th>
                  <th className="p-1.5 border border-slate-300">Reported Profit</th>
                  <th className="p-1.5 border border-slate-300">Fitted Profit</th>
                  <th className="p-1.5 border border-slate-300">Profit Error</th>
                </tr>
              </thead>
              <tbody className="font-mono text-slate-700">
                {quarters.slice(-8).map((q, idx) => {
                  const hf = historical[quarters.length - 8 + idx] || historical[idx];
                  return (
                    <tr key={q.period} className="even:bg-slate-50">
                      <td className="p-1.5 border border-slate-300 font-medium">{q.label}</td>
                      <td className="p-1.5 border border-slate-300">{formatMoney(q.revenue, currency)}</td>
                      <td className="p-1.5 border border-slate-300">{formatMoney(hf?.fittedRevenue, currency)}</td>
                      <td className="p-1.5 border border-slate-300 font-bold">{hf?.revenueErrorPct != null ? `${hf.revenueErrorPct}%` : "—"}</td>
                      <td className="p-1.5 border border-slate-300">{formatMoney(q.netIncome, currency)}</td>
                      <td className="p-1.5 border border-slate-300">{formatMoney(hf?.fittedNetIncome, currency)}</td>
                      <td className="p-1.5 border border-slate-300 font-bold">{hf?.netIncomeErrorPct != null ? `${hf.netIncomeErrorPct}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* News Sentiment Intelligence */}
          {news && (
            <div className="border-t border-slate-200 pt-3 text-xs">
              <span className="font-bold text-slate-900">Live News Sentiment Overview:</span>{" "}
              <span className="capitalize font-semibold text-slate-800">{news.overallSentiment.label}</span>{" "}
              (Score: {news.overallSentiment.score} · {news.articleCount} articles analyzed over 90 days)
            </div>
          )}

          {/* Footer Disclaimer */}
          <div className="border-t border-slate-300 pt-3 text-[10px] text-slate-500 justify-between flex items-center">
            <span>Generated via QF Financial Analytics Platform · Data via Yahoo Finance</span>
            <span>Statistical estimates — Not financial advice</span>
          </div>
        </div>
      </div>
    </div>
  );
}

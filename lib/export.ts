import type { StockBundle } from "./types";
import { formatMoney } from "./format";

export function exportForecastToCSV(bundle: StockBundle) {
  const { symbol, stats, forecast, quarters } = bundle;
  const currency = stats.currency || "USD";
  const rows: string[][] = [];

  // Metadata Header
  rows.push([`Stock Quarterly Forecast & Cross-Check Report`]);
  rows.push([`Ticker`, symbol]);
  rows.push([`Company Name`, stats.shortName || symbol]);
  rows.push([`Last Price`, `${stats.lastPrice ?? "N/A"} ${currency}`]);
  rows.push([`Model Selection`, forecast.method || "Auto-Tuned ML Model"]);
  rows.push([`Model Confidence Score`, `${forecast.summary?.confidenceScore ?? "N/A"}%`]);
  rows.push([`Revenue Accuracy Score`, `${forecast.summary?.revenueAccuracyPct ?? "N/A"}%`]);
  rows.push([`Net Income Accuracy Score`, `${forecast.summary?.netIncomeAccuracyPct ?? "N/A"}%`]);
  rows.push([]);

  // Section 1: Historical Results vs Fitted Model Cross-Check
  rows.push([`HISTORICAL RESULTS & MODEL FIT CROSS-CHECK`]);
  rows.push([
    "Quarter Period",
    "Quarter Label",
    `Reported Revenue (${currency})`,
    `Model Fitted Revenue (${currency})`,
    "Revenue Fit Error (%)",
    `Reported Net Profit (${currency})`,
    `Model Fitted Net Profit (${currency})`,
    "Net Profit Fit Error (%)",
  ]);

  const historical = forecast.historicalFitted || [];
  for (let i = 0; i < quarters.length; i++) {
    const q = quarters[i];
    const hf = historical[i];
    rows.push([
      q.period,
      q.label,
      q.revenue != null ? String(q.revenue) : "",
      hf?.fittedRevenue != null ? String(hf.fittedRevenue) : "",
      hf?.revenueErrorPct != null ? `${hf.revenueErrorPct}%` : "",
      q.netIncome != null ? String(q.netIncome) : "",
      hf?.fittedNetIncome != null ? String(hf.fittedNetIncome) : "",
      hf?.netIncomeErrorPct != null ? `${hf.netIncomeErrorPct}%` : "",
    ]);
  }
  rows.push([]);

  // Section 2: Future 4-Quarter Projections
  rows.push([`FORWARD 4-QUARTER FORECAST PROJECTIONS`]);
  rows.push([
    "Forecast Quarter",
    "Label",
    `Base Revenue (${currency})`,
    `Lower Band (${currency})`,
    `Upper Band (${currency})`,
    `Optimistic Revenue (${currency})`,
    `Pessimistic Revenue (${currency})`,
    `Base Net Income (${currency})`,
    "Base Projected EPS",
  ]);

  const points = forecast.points || [];
  for (const p of points) {
    const rev = p.revenue;
    const inc = p.netIncome;
    const eps = p.eps;
    rows.push([
      p.period,
      p.label,
      rev?.base != null ? String(rev.base) : "",
      rev?.lower != null ? String(rev.lower) : "",
      rev?.upper != null ? String(rev.upper) : "",
      rev?.optimistic != null ? String(rev.optimistic) : "",
      rev?.pessimistic != null ? String(rev.pessimistic) : "",
      inc?.base != null ? String(inc.base) : "",
      eps?.base != null ? String(eps.base) : "",
    ]);
  }

  // Convert to CSV Blob
  const csvContent = rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${symbol}_stock_forecast_report.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

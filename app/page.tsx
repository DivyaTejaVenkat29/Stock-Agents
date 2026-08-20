"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowDown, ArrowUp, Minus, Sparkles, FileText } from "lucide-react";
import AppShell from "@/components/AppShell";
import { SCENARIO_LABELS } from "@/components/Navbar";
import ScenarioControlBar from "@/components/ScenarioControlBar";
import MetricCards from "@/components/MetricCards";
import CrossCheckPanel from "@/components/CrossCheckPanel";
import ForecastChart from "@/components/ForecastChart";
import NewsPanel from "@/components/NewsPanel";
import ScenarioSimulator from "@/components/ScenarioSimulator";
import PeerComparison from "@/components/PeerComparison";
import ExecutivePrintReport from "@/components/ExecutivePrintReport";
import TechnicalSignalsCard from "@/components/TechnicalSignalsCard";
import ValuationConsensusPanel from "@/components/ValuationConsensusPanel";
import SeasonalityVolatilityCard from "@/components/SeasonalityVolatilityCard";
import PatternRecognitionCard from "@/components/PatternRecognitionCard";
import NewsRegimeAnalysisPanel from "@/components/NewsRegimeAnalysisPanel";
import {
  ChartSkeleton,
  MetricCardsSkeleton,
  NewsSkeleton,
  SimulatorSkeleton,
} from "@/components/Skeletons";
import { fetchNews, fetchNewsRegimes, fetchPeers, fetchStock } from "@/lib/api";
import { formatDate, formatMoney, formatNumber, formatPercent, formatStockPrice } from "@/lib/format";
import { applySimulator } from "@/lib/simulate";
import { recommendScenario } from "@/lib/recommend";
import type { NewsBundle, NewsRegimeAnalysisResponse, PeerBenchmarkBundle, Scenario, ScenarioMode, SimulatorState, StockBundle } from "@/lib/types";

const DEFAULT_SYMBOL = "AAPL";

function TerminalContent() {
  const searchParams = useSearchParams();
  const urlParam = searchParams.get("symbol") || searchParams.get("ticker");
  const initialSymbol = urlParam ? urlParam.trim().toUpperCase() : DEFAULT_SYMBOL;

  const [symbol, setSymbol] = useState(initialSymbol);
  const [mode, setMode] = useState<ScenarioMode>("auto");
  const [sim, setSim] = useState<SimulatorState>({ growthDelta: 0, marginDelta: 0 });

  const [bundle, setBundle] = useState<StockBundle | null>(null);
  const [news, setNews] = useState<NewsBundle | null>(null);
  const [peers, setPeers] = useState<PeerBenchmarkBundle | null>(null);
  const [regimesData, setRegimesData] = useState<NewsRegimeAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [stockError, setStockError] = useState<string | null>(null);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [showReport, setShowReport] = useState(false);

  const load = useCallback(async (sym: string) => {
    setLoading(true);
    setStockError(null);
    setNewsError(null);
    setSim({ growthDelta: 0, marginDelta: 0 });

    const stockPromise = fetchStock(sym)
      .then((b) => setBundle(b))
      .catch((e: Error) => {
        setBundle(null);
        setStockError(e.message);
      });
    const newsPromise = fetchNews(sym)
      .then((n) => setNews(n))
      .catch((e: Error) => {
        setNews(null);
        setNewsError(e.message);
      });
    const peersPromise = fetchPeers(sym)
      .then((p) => setPeers(p))
      .catch(() => setPeers(null));
    const regimesPromise = fetchNewsRegimes(sym)
      .then((r) => setRegimesData(r))
      .catch(() => setRegimesData(null));

    await Promise.allSettled([stockPromise, newsPromise, peersPromise, regimesPromise]);
    setLoading(false);
  }, []);

  useEffect(() => {
    const target = urlParam ? urlParam.trim().toUpperCase() : DEFAULT_SYMBOL;
    setSymbol(target);
    load(target);
  }, [urlParam, load]);

  const onSearch = useCallback(
    (sym: string) => {
      setSymbol(sym);
      load(sym);
    },
    [load],
  );

  const adjustedPoints = useMemo(
    () => (bundle ? applySimulator(bundle, sim) : []),
    [bundle, sim],
  );

  const recommendation = useMemo(
    () => recommendScenario(bundle, news),
    [bundle, news],
  );
  const scenario: Scenario =
    mode === "auto" ? (recommendation?.scenario ?? "base") : mode;

  const stats = bundle?.stats;

  return (
    <AppShell
      symbol={symbol}
      scenario={mode}
      effectiveScenario={scenario}
      loading={loading}
      onSearch={onSearch}
      onScenarioChange={setMode}
    >
      <div className="space-y-4">
        {stockError && !loading && (
          <div className="flex items-center gap-2 rounded-lg border border-down/40 bg-down/10 p-4 text-sm text-down">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
            {stockError} — try another symbol (e.g. AAPL, NVDA, RELIANCE.NS).
          </div>
        )}

        {/* Ticker header strip */}
        {!loading && stats && bundle && (
          <section
            aria-label="Ticker overview"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-1 px-4 py-3"
          >
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-lg font-bold text-foreground">{bundle.symbol}</span>
                <span className="text-sm text-secondary">{stats.shortName ?? "—"}</span>
                {stats.sector && (
                  <span className="rounded border border-line px-1.5 py-0.5 text-[11px] text-muted">
                    {stats.sector}
                  </span>
                )}
                {bundle.sourcesUsed && bundle.sourcesUsed.length > 0 && (
                  <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-mono text-emerald-400" title={`Data aggregated from ${bundle.sourcesUsed.join(' and ')}`}>
                    Feed: {bundle.sourcesUsed.join(" + ")}
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-xl font-bold text-foreground">
                  {formatStockPrice(stats.lastPrice, stats.currency)}
                </span>
                {stats.changePercent != null && (
                  <span
                    className={`font-mono text-sm font-medium ${
                      stats.changePercent >= 0 ? "text-up" : "text-down"
                    }`}
                  >
                    {formatPercent(stats.changePercent)}
                  </span>
                )}
              </div>
              <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-secondary">
                <div className="flex gap-1.5">
                  <dt className="text-muted">Mkt cap</dt>
                  <dd className="font-mono">{formatMoney(stats.marketCap, stats.currency, 1)}</dd>
                </div>
                <div className="flex gap-1.5">
                  <dt className="text-muted">P/E</dt>
                  <dd className="font-mono">{formatNumber(stats.trailingPE, 1)}</dd>
                </div>
                <div className="flex gap-1.5">
                  <dt className="text-muted">Beta</dt>
                  <dd className="font-mono">{formatNumber(stats.beta, 2)}</dd>
                </div>
                <div className="flex gap-1.5">
                  <dt className="text-muted">52w range</dt>
                  <dd className="font-mono">
                    {formatStockPrice(stats.yearLow, stats.currency, 0)}–{formatStockPrice(stats.yearHigh, stats.currency, 0)}
                  </dd>
                </div>
                <div className="flex gap-1.5">
                  <dt className="text-muted">Next earnings</dt>
                  <dd className="font-mono">{formatDate(bundle.analyst.nextEarningsDate)}</dd>
                </div>
              </dl>
            </div>

            <button
              type="button"
              onClick={() => setShowReport(true)}
              className="flex items-center gap-1.5 rounded-md border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-rev hover:text-background transition-colors shadow"
            >
              <FileText className="h-4 w-4" />
              Executive PDF Report
            </button>
          </section>
        )}

        {/* Auto-scenario reasoning */}
        {!loading && mode === "auto" && recommendation && (
          <section
            aria-label="Automatic scenario selection"
            className="rounded-lg border border-line bg-surface-1 px-4 py-3"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Sparkles className="h-3.5 w-3.5 text-rev" aria-hidden />
                Auto scenario: {SCENARIO_LABELS[recommendation.scenario]}
              </span>
              {recommendation.signals.map((s) => (
                <span
                  key={s.label}
                  className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] ${
                    s.direction > 0
                      ? "border-up/30 bg-up/10 text-up"
                      : s.direction < 0
                        ? "border-down/30 bg-down/10 text-down"
                        : "border-line bg-surface-2 text-secondary"
                  }`}
                >
                  {s.direction > 0 ? (
                    <ArrowUp className="h-3 w-3" aria-hidden />
                  ) : s.direction < 0 ? (
                    <ArrowDown className="h-3 w-3" aria-hidden />
                  ) : (
                    <Minus className="h-3 w-3" aria-hidden />
                  )}
                  {s.label}
                </span>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-muted">
              The model weighs these live signals and applies the most likely scenario for you.
              Pick a scenario in the top bar to override it.
            </p>
          </section>
        )}

        {/* Scenario Controls Bar (Dedicated shadcn card layout) */}
        {!loading && (
          <ScenarioControlBar
            scenario={mode}
            effectiveScenario={scenario}
            onScenarioChange={setMode}
          />
        )}

        {loading ? <MetricCardsSkeleton /> : bundle && (
          <>
            <MetricCards bundle={bundle} scenario={scenario} adjustedPoints={adjustedPoints} />
            <TechnicalSignalsCard stats={bundle.stats} />
            <ValuationConsensusPanel stats={bundle.stats} />
            <SeasonalityVolatilityCard stats={bundle.stats} />
            <PatternRecognitionCard stats={bundle.stats} />
            <NewsRegimeAnalysisPanel data={regimesData} loading={loading} />
            <CrossCheckPanel bundle={bundle} />
          </>
        )}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            {loading ? <ChartSkeleton /> : bundle && (
              <ForecastChart bundle={bundle} scenario={scenario} adjustedPoints={adjustedPoints} />
            )}
            {loading ? <SimulatorSkeleton /> : bundle && (
              <ScenarioSimulator
                bundle={bundle}
                sim={sim}
                scenario={scenario}
                adjustedPoints={adjustedPoints}
                onChange={setSim}
              />
            )}
          </div>
          <div>
            {loading ? <NewsSkeleton /> : <NewsPanel news={news} error={newsError} />}
          </div>
        </div>

        {/* Peer Sector Benchmark Comparison */}
        <PeerComparison peersData={peers} loading={loading} onSelectTicker={onSearch} />

        {!loading && bundle && bundle.earningsHistory.length > 0 && (
          <section aria-label="Earnings history" className="rounded-lg border border-line bg-surface-1 p-4">
            <h2 className="mb-2 text-sm font-semibold text-foreground">
              EPS: reported vs. analyst estimate
            </h2>
            <div className="overflow-x-auto terminal-scroll">
              <table className="w-full text-left text-xs">
                <thead className="text-muted">
                  <tr>
                    <th className="py-1.5 pr-4 font-medium">Earnings date</th>
                    <th className="py-1.5 pr-4 font-medium">Estimate</th>
                    <th className="py-1.5 pr-4 font-medium">Reported</th>
                    <th className="py-1.5 font-medium">Surprise</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-secondary">
                  {bundle.earningsHistory.slice(-8).map((row) => (
                    <tr key={row.date} className="border-t border-line">
                      <td className="py-1.5 pr-4">{formatDate(row.date)}</td>
                      <td className="py-1.5 pr-4">{formatNumber(row.epsEstimate)}</td>
                      <td className="py-1.5 pr-4 text-foreground">{formatNumber(row.epsReported)}</td>
                      <td
                        className={`py-1.5 ${
                          row.surprisePercent == null
                            ? ""
                            : row.surprisePercent >= 0
                              ? "text-up"
                              : "text-down"
                        }`}
                      >
                        {formatPercent(row.surprisePercent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {bundle && (
          <ExecutivePrintReport
            bundle={bundle}
            news={news}
            isOpen={showReport}
            onClose={() => setShowReport(false)}
          />
        )}

        <footer className="border-t border-line py-3 text-center text-[11px] text-muted">
          Data from Yahoo Finance via yfinance · forecasts are statistical estimates, not investment advice.
        </footer>
      </div>
    </AppShell>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<MetricCardsSkeleton />}>
      <TerminalContent />
    </Suspense>
  );
}


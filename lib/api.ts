import type {
  LiveMarketGridResponse,
  NewsBundle,
  NewsRegimeAnalysisResponse,
  Nifty100TargetItem,
  PeerBenchmarkBundle,
  SectorHeatmapResponse,
  SectorTimeseriesResponse,
  StockBundle,
  StockChartResponse,
  CuratedBasketsResponse,
  LongTermStockAnalysis,
  PortfolioAnalysisResponse,
  PortfolioHoldingInput,
  OpeningBellIntelligence,
  MarketChartPatternResponse,
} from "./types";

import { resolveStockSymbol } from "./stockDirectory";

const BASE = "/api/backend";

async function getJson<T>(path: string): Promise<T> {
  let res: Response;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000); // 30-second client timeout
  try {
    res = await fetch(`${BASE}${path}`, { cache: "no-store", signal: controller.signal });
  } catch (netErr: any) {
    if (netErr?.name === "AbortError") {
      throw new Error("Data retrieval timed out. Service is temporarily busy; please retry.");
    }
    // If backend is restarting or temporarily uncontactable
    throw new Error(netErr?.message || "Backend service currently reconnecting. Please retry in a few seconds.");
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = body.detail;
    } catch {
      // keep default detail
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export function fetchStock(symbol: string): Promise<StockBundle> {
  const resolved = resolveStockSymbol(symbol);
  return getJson<StockBundle>(`/stock/${encodeURIComponent(resolved)}`);
}

export function fetchPeers(symbol: string): Promise<PeerBenchmarkBundle> {
  const resolved = resolveStockSymbol(symbol);
  return getJson<PeerBenchmarkBundle>(`/peers/${encodeURIComponent(resolved)}`);
}

export function fetchNifty100Targets(): Promise<Nifty100TargetItem[]> {
  return getJson<Nifty100TargetItem[]>("/nifty100/targets");
}

/** News + sentiment covering the last quarter (~90 days) to today. */
export function fetchNews(symbol: string): Promise<NewsBundle> {
  const resolved = resolveStockSymbol(symbol);
  return getJson<NewsBundle>(`/news/${encodeURIComponent(resolved)}`);
}

/** Historical price behavior across 4 News and Macro Regimes */
export function fetchNewsRegimes(symbol: string): Promise<NewsRegimeAnalysisResponse> {
  const resolved = resolveStockSymbol(symbol);
  return getJson<NewsRegimeAnalysisResponse>(`/analysis/news-regimes/${encodeURIComponent(resolved)}`);
}

/** Live/historical OHLCV candle chart data for real-time stock charts */
export function fetchStockChart(symbol: string, range: string = "1mo", interval?: string): Promise<StockChartResponse> {
  const resolved = resolveStockSymbol(symbol);
  const query = new URLSearchParams({ range });
  if (interval) query.set("interval", interval);
  return getJson<StockChartResponse>(`/stock/chart/${encodeURIComponent(resolved)}?${query.toString()}`);
}

/** Real-time Indian sector heatmap and market breadth */
export function fetchSectorHeatmap(period: string = "1d"): Promise<SectorHeatmapResponse> {
  return getJson<SectorHeatmapResponse>(`/market/sector-heatmap?period=${encodeURIComponent(period)}`);
}

/** Standardized comparative stock price return time-series for a sector (from plot_stocks) */
export function fetchSectorTimeseries(sector: string, period: string = "1d"): Promise<SectorTimeseriesResponse> {
  const query = new URLSearchParams({ sector, period });
  return getJson<SectorTimeseriesResponse>(`/market/sector-timeseries?${query.toString()}`);
}

/** Bulk 1m/5m live intraday streaming candle charts (dash_apps.py equivalent) */
export function fetchLiveMarketGrid(sector: string = "Banking & Financials"): Promise<LiveMarketGridResponse> {
  const query = new URLSearchParams({ sector });
  return getJson<LiveMarketGridResponse>(`/market/live-grid?${query.toString()}`);
}

/** Permanently save a stock into a sector */
export async function addStockToSector(symbol: string, sector: string, name?: string): Promise<{ success: boolean }> {
  const res = await fetch(`${BASE}/market/sector/stock/add`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol, sector, name }),
  });
  if (!res.ok) throw new Error("Failed to add stock to sector");
  return res.json();
}

/** Permanently remove a stock from a sector */
export async function removeStockFromSector(symbol: string, sector: string): Promise<{ success: boolean }> {
  const res = await fetch(`${BASE}/market/sector/stock/remove`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbol, sector }),
  });
  if (!res.ok) throw new Error("Failed to remove stock from sector");
  return res.json();
}

/** Reset all sector customizations */
export async function resetSectorStocks(): Promise<{ success: boolean }> {
  const res = await fetch(`${BASE}/market/sector/stock/reset`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to reset sector stocks");
  return res.json();
}

export interface LLMProviderInfo {
  id: string;
  name: string;
  model: string;
  status: "active" | "requires_key" | "offline";
  speed: string;
  is_default: boolean;
}

export interface LLMModelsResponse {
  providers: LLMProviderInfo[];
  active_provider_count: number;
}

export interface ChatMessage {
  id?: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp?: string;
}

export interface ChatResponsePayload {
  message: {
    role: "assistant";
    content: string;
  };
  model: string;
  provider: string;
  latency_ms: number;
  stock_context?: {
    symbol: string;
    company_name: string;
    sector: string;
    current_price: number;
    change_pct: number;
    day_range: string;
    year_range: string;
    market_cap_cr?: number;
    recent_news: string[];
  } | null;
  suggested_followups: string[];
}

export function fetchLLMModels(): Promise<LLMModelsResponse> {
  return getJson<LLMModelsResponse>("/llm/models");
}

export async function sendLLMChat(
  messages: ChatMessage[],
  provider: string = "auto",
  symbol?: string | null,
  temperature: number = 0.3
): Promise<ChatResponsePayload> {
  const res = await fetch(`${BASE}/llm/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      provider,
      symbol: symbol || undefined,
      temperature,
    }),
  });
  if (!res.ok) {
    let detail = `Chat request failed (${res.status})`;
    try {
      const b = await res.json();
      if (b?.detail) detail = b.detail;
    } catch { }
    throw new Error(detail);
  }
  return res.json();
}
export interface QuarterlyHistoryItem {
  period: string;
  label: string;
  revenue_cr: number;
  pat_cr: number;
  ebitda_margin_pct: number;
}

export interface CatalystItem {
  title: string;
  publisher: string;
  published: string;
  link: string;
  sentiment: "POSITIVE" | "NEGATIVE" | "NEUTRAL";
  sentiment_score: number;
  tag: string;
}

export interface LatestQuarterData {
  period: string;
  label: string;
  revenue_cr: number;
  revenue_yoy_pct: number;
  revenue_qoq_pct: number;
  pat_cr: number;
  pat_yoy_pct: number;
  pat_qoq_pct: number;
  ebitda_margin_pct: number;
  result_status: "BEAT" | "MISS" | "INLINE";
  reaction_label: string;
  reaction_tag: "beat_stalled" | "beat_rally" | "miss_drop" | "neutral";
}

export interface ShareholdingData {
  promoter_pct: number;
  fii_pct: number;
  dii_pct: number;
  public_pct: number;
}

export interface QuarterlyStockItem {
  symbol: string;
  display_symbol: string;
  company_name: string;
  sector: string;
  current_price: number;
  change_pct: number;
  market_cap_cr: number;
  pe_ratio: number;
  pb_ratio?: number;
  roe_pct?: number;
  roce_pct?: number;
  debt_to_equity?: number;
  dividend_yield_pct?: number;
  book_value?: number;
  high_52w?: number;
  low_52w?: number;
  whale_activity?: string;
  shareholding?: ShareholdingData;
  pros?: string[];
  cons?: string[];
  latest_quarter: LatestQuarterData;
  historical_quarters: QuarterlyHistoryItem[];
  catalysts: CatalystItem[];
  positive_catalyst_count: number;
  negative_catalyst_count: number;
  overall_sentiment_score: number;
}

export interface ScreenerSummary {
  total_screened: number;
  beat_count: number;
  miss_count: number;
  inline_count: number;
  beat_ratio_pct: number;
  median_pat_growth_pct: number;
  positive_news_count: number;
  top_performing_sector: string;
}

export interface QuarterlyScreenerResponse {
  stocks: QuarterlyStockItem[];
  total_count: number;
  sectors: string[];
  summary: ScreenerSummary;
  cached_at: number;
}

/** Fetch bulk Sector Heatmap & market leaders quarterly earnings screener */
export function fetchQuarterlyScreener(limit: number = 200): Promise<QuarterlyScreenerResponse> {
  return getJson<QuarterlyScreenerResponse>(`/screener/quarterly?limit=${limit}`);
}

/** Fetch universal live quarterly earnings and catalyst details for any searched stock */
export function fetchStockQuarterlyDetails(symbol: string): Promise<QuarterlyStockItem> {
  return getJson<QuarterlyStockItem>(`/screener/stock/${encodeURIComponent(symbol)}`);
}

/** Fetch Post-Market 'Why Did It Move?' Causal Retrospectives */
export function fetchPostMarketDebriefs(symbol?: string, tag?: string): Promise<{ total_debriefs_count: number; debriefs: Record<string, unknown>[]; model_status?: Record<string, unknown> }> {
  let url = `/trading/post-market-debriefs?limit=100`;
  if (symbol) url += `&symbol=${encodeURIComponent(symbol)}`;
  if (tag) url += `&tag=${encodeURIComponent(tag)}`;
  return getJson<{ total_debriefs_count: number; debriefs: Record<string, unknown>[]; model_status?: Record<string, unknown> }>(url);
}

/** Trigger Machine Learning Training on Causal Retrospectives & DPO Dataset */
export function trainCausalModel(force: boolean = true): Promise<{ status: string; message: string; metrics: Record<string, unknown> }> {
  return fetch(`${BASE}/trading/causal/train?force=${force}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Failed to train causal model");
    }
    return res.json();
  });
}

/** Fetch current Causal AI Model Training Status, Loss Curve & Feature Weights */
export function fetchCausalModelStatus(): Promise<{ is_trained: boolean; metadata: Record<string, unknown> }> {
  return getJson<{ is_trained: boolean; metadata: Record<string, unknown> }>(`/trading/causal/model-status`);
}

/** Trigger Daily Local AI Model Retraining (Intel Core i5 Fast Path) */
export async function trainLocalModel(): Promise<{
  status: string;
  message: string;
  metrics: {
    accuracy_pct: number;
    sample_count: number;
    train_samples: number;
    test_samples: number;
    training_duration_ms: number;
    f1_weighted: number;
    precision_pct: number;
    recall_pct: number;
    hardware: string;
    classes: string[];
    top_bullish_cues?: string[];
    top_trap_cues?: string[];
  };
}> {
  const res = await fetch(`${BASE}/trading-agents/train-local`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Failed to train local model");
  }
  return res.json();
}

/** Fetch Local AI Model Readiness & Training Metadata */
export function fetchLocalModelStatus(): Promise<{
  is_trained: boolean;
  metadata: {
    trained_at?: string;
    sample_count?: number;
    train_samples?: number;
    test_samples?: number;
    accuracy_pct?: number;
    f1_weighted?: number;
    precision_pct?: number;
    recall_pct?: number;
    training_duration_ms?: number;
    hardware?: string;
    top_bullish_cues?: string[];
    top_trap_cues?: string[];
  };
}> {
  return getJson(`/trading-agents/model-status`);
}

/** Log verified alert outcomes into feedback dataset for daily retraining */
export async function logStrategyAlertFeedback(records: Array<{
  strat_id: string;
  strat_name: string;
  symbol: string;
  side: string;
  entry_price: number;
  target_price: number;
  sl_price: number;
  status: string;
  realized_pnl_pct: number;
  reason: string;
}>): Promise<{ status: string; logged_count: number; message: string }> {
  const res = await fetch(`${BASE}/strategy/log-alert-feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(records),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Failed to log alert feedback");
  }
  return res.json();
}

/** Predict causal driver, trap probability, and counterfactual action for any catalyst */
export function predictCausalOutcome(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return fetch(`${BASE}/trading/causal/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Failed to predict causal outcome");
    }
    return res.json();
  });
}

/** Long-term fundamental research, valuation assessment, and moat analysis for any stock */
export function fetchLongTermStock(symbol: string): Promise<LongTermStockAnalysis> {
  const resolved = resolveStockSymbol(symbol);
  return getJson<LongTermStockAnalysis>(`/research/stock/${encodeURIComponent(resolved)}`);
}

/** Analyze an investor's held portfolio for valuation risk, CAGR, and Hold/Add/Trim actions */
export function analyzePortfolio(holdings: PortfolioHoldingInput[]): Promise<PortfolioAnalysisResponse> {
  return fetch(`${BASE}/research/portfolio`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ holdings }),
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Failed to analyze portfolio");
    }
    return res.json();
  });
}

/** Curated long-term stock baskets (Coffee Can, Undervalued Bluechips, GARP, Dividends) */
export function fetchCuratedBaskets(): Promise<CuratedBasketsResponse> {
  return getJson<CuratedBasketsResponse>("/research/curated-baskets");
}

/** High-conviction intraday index patterns and order execution levels for Nifty 50, Bank Nifty, and Sensex across timeframes */
export function fetchIndexPatterns(timeframe = "15m", forceRefresh = false): Promise<import("./types").IndexTradeOrder[]> {
  const params = new URLSearchParams({ timeframe });
  if (forceRefresh) params.append("force_refresh", "true");
  return getJson<import("./types").IndexTradeOrder[]>(`/index-patterns?${params.toString()}`);
}

/** Force real-time active pattern scan across Nifty 50, Bank Nifty, and Sensex */
export function forceScanIndexPatterns(timeframe = "15m"): Promise<import("./types").IndexTradeOrder[]> {
  return fetch(`${BASE}/index-patterns/scan?timeframe=${encodeURIComponent(timeframe)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Failed to trigger real-time index pattern scan");
    }
    return res.json();
  });
}

/** Clear active setup for an index to allow a fresh scan */
export function clearActiveIndexPattern(index = "ALL", timeframe = "15m"): Promise<{ cleared: boolean; count: number; timeframe: string }> {
  const params = new URLSearchParams({ index, timeframe });
  return fetch(`${BASE}/index-patterns/clear?${params.toString()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Failed to clear active index pattern");
    }
    return res.json();
  });
}

/** Pre-Market Opening Bell, Global Cues (US, UK, Asia), Macroeconomics, Media Watchlists & Stock Impact Matrix */
export function fetchOpeningBellIntelligence(forceRefresh = false): Promise<OpeningBellIntelligence> {
  const params = new URLSearchParams();
  if (forceRefresh) params.append("force", "true");
  return getJson<OpeningBellIntelligence>(`/market/opening-bell?${params.toString()}`);
}

/** Market-Wide Chart Pattern Scanner (Economic Times & SnapPChart Style) */
export function fetchMarketChartPatterns(
  timeframe = "15m",
  forceRefresh = false,
  filters?: { direction?: string; status?: string; minGrade?: string }
): Promise<MarketChartPatternResponse> {
  const params = new URLSearchParams({ timeframe });
  if (forceRefresh) params.append("force", "true");
  if (filters?.direction && filters.direction !== "ALL") params.append("direction", filters.direction);
  if (filters?.status && filters.status !== "ALL") params.append("status", filters.status);
  if (filters?.minGrade && filters.minGrade !== "ALL") params.append("min_grade", filters.minGrade);
  return getJson<MarketChartPatternResponse>(`/market/chart-patterns?${params.toString()}`);
}

/** Jio SIM SMS Alert Gateway Interfaces & API Endpoints */
export interface JioSmsStatusResponse {
  enabled: boolean;
  gateway_url: string;
  recipient_phones: string[];
  recipient_phone: string;
  phone_count: number;
  min_grade: "A+" | "A" | "B" | "ALL";
  daily_quota: number;
  sent_today: number;
  remaining_today: number;
  has_token: boolean;
  last_alerts: Array<{
    symbol: string;
    pattern: string;
    action: string;
    recipients_count?: number;
    time: string;
    timestamp: string;
  }>;
}

export function fetchJioSmsStatus(): Promise<JioSmsStatusResponse> {
  return getJson<JioSmsStatusResponse>("/alerts/sms/status");
}

export function updateJioSmsConfig(payload: {
  enabled?: boolean;
  gateway_url?: string;
  api_token?: string;
  recipient_phones?: string[];
  recipient_phone?: string;
  daily_quota?: number;
  min_grade?: string;
}): Promise<{ status: string; config: any }> {
  return fetch(`/api/backend/alerts/sms/config`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Failed to update Jio SMS config");
    }
    return res.json();
  });
}

export function sendTestJioSms(recipientPhone?: string | string[], message?: string): Promise<{ success: boolean; message: string; sent_count?: number }> {
  return fetch(`/api/backend/alerts/sms/test`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ recipient_phone: recipientPhone, message }),
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Failed to dispatch test SMS");
    }
    return res.json();
  });
}

export function dispatchPatternJioSms(payload: {
  symbol: string;
  pattern_name: string;
  action: string;
  price: number;
  target: number;
  sl: number;
  grade?: string;
  vol_ratio?: number;
}): Promise<{ success: boolean; message: string }> {
  return fetch(`/api/backend/alerts/sms/dispatch-pattern`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).then(async (res) => {
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Failed to dispatch pattern SMS");
    }
    return res.json();
  });
}

export interface VectorbtBacktestResult {
  status: "SUCCESS" | "ERROR";
  strategy?: string;
  message?: string;
  summary?: {
    total_return_pct: number;
    sharpe_ratio: number;
    max_drawdown_pct: number;
    win_rate_pct: number;
    profit_factor: number;
    total_trades: number;
    final_value: number;
  };
  recent_trades?: Array<{
    entry_price: number;
    exit_price: number;
    pnl: number;
    return_pct: number;
    direction: string;
    status: "WIN" | "LOSS";
  }>;
}

export function runVectorbtBacktest(
  symbol: string,
  strategy: string = "SUPERTREND_MOMENTUM",
  timeframe: string = "1d",
  stopLossPct: number = 0.015,
  takeProfitPct: number = 0.03
): Promise<VectorbtBacktestResult> {
  const params = new URLSearchParams({
    symbol,
    strategy,
    timeframe,
    stop_loss_pct: String(stopLossPct),
    take_profit_pct: String(takeProfitPct),
  });
  return getJson<VectorbtBacktestResult>(`/backtest/run?${params.toString()}`);
}




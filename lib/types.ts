export type Scenario = "optimistic" | "base" | "pessimistic";

/** Toggle state: a manual scenario, or "auto" — let the model pick from live signals. */
export type ScenarioMode = Scenario | "auto";

export interface Quarter {
  period: string;
  label: string;
  revenue: number | null;
  netIncome: number | null;
  grossProfit: number | null;
  operatingIncome: number | null;
  eps: number | null;
  source?: string;
}

export interface ScenarioValues {
  base: number;
  lower: number;
  upper: number;
  optimistic: number;
  pessimistic: number;
}

export interface ForecastPoint {
  period: string;
  label: string;
  isForecast: true;
  revenue?: ScenarioValues;
  netIncome?: ScenarioValues;
  eps?: ScenarioValues;
}

export interface BacktestItem {
  actual: number;
  predicted: number;
  absError: number;
  errorPct: number;
  accuracyPct: number;
}

export interface LatestQuarterValidation {
  period: string | null;
  revenue: BacktestItem | null;
  netIncome: BacktestItem | null;
}

export interface HistoricalFittedItem {
  period: string;
  label: string;
  actualRevenue: number | null;
  fittedRevenue: number | null;
  revenueErrorPct: number | null;
  actualNetIncome: number | null;
  fittedNetIncome: number | null;
  netIncomeErrorPct: number | null;
}

export interface EvaluatedModelItem {
  name: string;
  cvMape: number;
  r2: number;
  isSelected: boolean;
}

export interface ForecastSummary {
  nextQuarterRevenue: number | null;
  nextQuarterNetIncome: number | null;
  nextQuarterEps: number | null;
  confidenceScore: number | null;
  revenueModel?: string | null;
  netIncomeModel?: string | null;
  revenueR2: number | null;
  netIncomeR2: number | null;
  revenueAccuracyPct: number | null;
  netIncomeAccuracyPct: number | null;
  revenueMape: number | null;
  netIncomeMape: number | null;
  revenueEvaluatedModels?: EvaluatedModelItem[];
  netIncomeEvaluatedModels?: EvaluatedModelItem[];
  latestQuarterValidation?: LatestQuarterValidation;
  historyQuarters: number;
}

export interface Forecast {
  available: boolean;
  reason?: string;
  method?: string;
  confidenceIntervalPercent?: number;
  summary?: ForecastSummary;
  points?: ForecastPoint[];
  historicalFitted?: HistoricalFittedItem[];
}

export interface KeyStats {
  symbol: string | null;
  shortName: string | null;
  sector: string | null;
  industry: string | null;
  currency: string | null;
  lastPrice: number | null;
  previousClose: number | null;
  changePercent: number | null;
  quarterPriceChangePercent: number | null;
  marketCap: number | null;
  trailingPE: number | null;
  forwardPE: number | null;
  priceToSales?: number | null;
  priceToBook?: number | null;
  enterpriseToEbitda?: number | null;
  valuationStatus?: string | null;
  trailingEps: number | null;
  forwardEps: number | null;
  dividendYield: number | null;
  beta: number | null;
  profitMargins: number | null;
  revenueGrowth: number | null;
  yearHigh: number | null;
  yearLow: number | null;
  sharesOutstanding: number | null;
  recommendationKey: string | null;
  recommendationMean?: number | null;
  targetMeanPrice: number | null;
  targetHighPrice?: number | null;
  targetLowPrice?: number | null;
  targetUpsidePercent?: number | null;
  numberOfAnalystOpinions: number | null;
  sma50?: number | null;
  sma200?: number | null;
  rsi14?: number | null;
  trendSignal?: string | null;
  healthScore?: number | null;
  volatilityPercent?: number | null;
  expectedMovePercent?: number | null;
  patternDetected?: string | null;
  patternBias?: string | null;
  institutionalFlow?: string | null;
}

export interface EarningsRow {
  date: string;
  epsEstimate: number | null;
  epsReported: number | null;
  surprisePercent: number | null;
}

export interface AnalystCalendar {
  nextEarningsDate: string | null;
  epsEstimateAvg: number | null;
  epsEstimateLow: number | null;
  epsEstimateHigh: number | null;
  revenueEstimateAvg: number | null;
  revenueEstimateLow: number | null;
  revenueEstimateHigh: number | null;
}

export interface StockBundle {
  symbol: string;
  stats: KeyStats;
  quarters: Quarter[];
  earningsHistory: EarningsRow[];
  analyst: AnalystCalendar;
  forecast: Forecast;
  sourcesUsed?: string[];
}

export interface Sentiment {
  score: number;
  label: "positive" | "neutral" | "negative";
}

export interface NewsArticle {
  title: string;
  summary: string;
  link: string | null;
  published: string | null;
  imageUrl: string | null;
  source: string | null;
  sentiment: Sentiment & { positiveHits: number; negativeHits: number };
}

export interface SentimentBucket {
  label: string;
  start: string;
  end: string;
  count: number;
  avgScore: number;
}

export interface QuarterTimeline {
  buckets: SentimentBucket[];
  quarterScore: number;
  trend: "improving" | "stable" | "worsening" | "insufficient";
}

export interface NewsBundle {
  symbol: string;
  query: string;
  days: number;
  articleCount: number;
  overallSentiment: Sentiment & {
    counts: { positive: number; neutral: number; negative: number };
  };
  quarterTimeline?: QuarterTimeline;
  articles: NewsArticle[];
}

export interface SimulatorState {
  /** Additional quarter-over-quarter revenue growth, e.g. 0.02 = +2% per quarter. */
  growthDelta: number;
  /** Net-margin change in percentage points applied to forecast net income. */
  marginDelta: number;
}

export interface PeerBenchmarkBundle {
  targetSymbol: string;
  targetStats: KeyStats;
  sector: string;
  peers: KeyStats[];
}

export interface AnalystRationale {
  what: string;
  why: string[];
  howLong: string;
  catalysts: string[];
  risks: string[];
}

export interface Nifty100TargetItem {
  symbol: string;
  name: string;
  sector: string;
  lastPrice: number;
  currency: string;
  changePercent?: number | null;
  targetMeanPrice: number;
  targetLowPrice: number;
  targetHighPrice: number;
  targetUpsidePercent: number;
  recommendationKey: string;
  recommendationMean: number;
  numberOfAnalystOpinions: number;
  trailingPE?: number | null;
  forwardPE?: number | null;
  profitMargins?: number | null;
  revenueGrowth?: number | null;
  rationale: AnalystRationale;
}

export interface RegimeStats {
  dayCount: number;
  pctOfTotal: number;
  avgReturn: number;
  medianReturn: number;
  winRate: number;
  avgIntradayVol: number;
  volumeMultiplier: number;
  avgGap: number;
  avgDrift: number;
  bestDay: number;
  worstDay: number;
  volatilityStd: number;
  empiricalBeta: number;
}

export interface DriftTrajectoryPoint {
  day: string;
  companyNews: number;
  positiveGlobal: number;
  negativeGlobal: number;
  nonNews: number;
}

export interface RecentEventItem {
  date: string;
  regime: "news_day" | "non_news_day" | "positive_global" | "negative_global";
  returnPercent: number;
  gapPercent: number;
  driftPercent: number;
  intradayRange: number;
  volumeMultiplier: number;
  globalReturn: number;
  closePrice: number;
  headline?: string;
  newsUrl?: string;
  source?: string;
  hasDirectLink?: boolean;
}

export interface NewsRegimeInsight {
  type: "warning" | "positive" | "info" | "neutral" | "strategy";
  title: string;
  text: string;
}

export interface NewsRegimeAnalysisResponse {
  symbol: string;
  marketContext: {
    isIndianEquities: boolean;
    primaryBenchmark: string;
    globalBenchmark: string;
    currency: string;
    sampleDays: number;
  };
  regimes: {
    newsDay: RegimeStats;
    nonNewsDay: RegimeStats;
    positiveGlobal: RegimeStats;
    negativeGlobal: RegimeStats;
  };
  driftTrajectories: DriftTrajectoryPoint[];
  recentEvents: RecentEventItem[];
  insights: NewsRegimeInsight[];
}

export interface StockChartPoint {
  timestamp: number;
  date: string;
  displayTime: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  volume: number;
}

export interface StockChartResponse {
  symbol: string;
  range: string;
  interval: string;
  currency: string;
  currentPrice: number;
  change: number;
  changePercent: number;
  high: number;
  low: number;
  targetMeanPrice?: number | null;
  shortName?: string;
  marketStatus?: "OPEN" | "CLOSED";
  lastMarketTime?: string | null;
  isLiveSynced?: boolean;
  points: StockChartPoint[];
}

export interface SectorHeatmapStockItem {
  symbol: string;
  shortSymbol: string;
  name: string;
  sector: string;
  price: number;
  change: number;
  changePercent: number;
  openPrice?: number | null;
  previousClose?: number | null;
  standardizedPrice?: number;
  normalizedPrice?: number;
  dayHigh?: number | null;
  dayLow?: number | null;
  volume?: number;
  sparkline?: number[];
  currency: string;
}

export interface SectorHeatmapGroup {
  sector: string;
  indexSymbol: string;
  indexName: string;
  indexChangePercent: number;
  avgChangePercent: number;
  avgStandardizedPrice?: number;
  color: string;
  gainersCount: number;
  losersCount: number;
  stocksCount: number;
  stocks: SectorHeatmapStockItem[];
}

export interface SectorHeatmapResponse {
  lastUpdated: string;
  totalStocks: number;
  totalGainers: number;
  totalLosers: number;
  marketBreadth: number;
  sectors: SectorHeatmapGroup[];
  allStocks: SectorHeatmapStockItem[];
}

export interface SectorTimeseriesItem {
  symbol: string;
  legendName?: string;
  shortSymbol: string;
  name: string;
  color: string;
  currentReturn: number;
  currentPrice?: number;
  data: number[];
  stdData?: number[];
  rawPrices?: number[];
}

export interface SectorTimeseriesResponse {
  sector: string;
  indexSymbol?: string;
  period: string;
  timestamps: string[];
  isoDates?: string[];
  series: SectorTimeseriesItem[];
}

export interface LiveGridPoint {
  time: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  volume: number;
}

export interface LiveGridStockItem {
  symbol: string;
  shortSymbol: string;
  name: string;
  currentPrice: number;
  change: number;
  changePercent: number;
  high: number;
  low: number;
  points: LiveGridPoint[];
}

export interface LiveMarketGridResponse {
  sector: string;
  timestamp: string;
  totalStocks: number;
  stocks: LiveGridStockItem[];
}

export interface PostMarketDebriefItem {
  symbol: string;
  company_name: string;
  headline: string;
  price_direction: string;
  day_change_pct: number;
  relative_volume_rvol: number;
  delivery_pct: number;
  block_deal_value_cr: number;
  vwap_deviation_pct: number;
  pre_event_runup_pct: number;
  expectation_gap: string;
  sector_name: string;
  sector_return_pct: number;
  macro_regime: string;
  crude_oil_price: number;
  us_10y_yield: number;
  fii_dii_net_flow_cr: number;
  naive_sentiment_score: number;
  naive_predicted_action: string;
  causal_tag: string;
  trap_type: string;
  root_cause_summary: string;
  key_drivers: string[];
  optimal_counterfactual_action: string;
  dpo_chosen_response: string;
  dpo_rejected_response: string;
  dpo_reward_score: number;
  confidence_score: number;
  published_at: string;
  source_outlet: string;
  source_url?: string;
}

export interface CausalLossEpoch {
  epoch: number;
  train_loss: number;
  val_loss: number;
  train_acc: number;
  val_acc: number;
}

export interface CausalTrainingMetrics {
  total_samples: number;
  train_samples: number;
  test_samples: number;
  causal_tag_accuracy: number;
  causal_tag_f1: number;
  trap_detection_accuracy: number;
  trap_detection_sensitivity: number;
  return_prediction_mae: number;
  dpo_pairs_compiled: number;
  training_duration_sec: number;
  trained_at: string;
  epochs_trained: number;
  loss_curve: CausalLossEpoch[];
  feature_importances: Record<string, number>;
  tag_distribution: Record<string, number>;
}

export interface CausalModelStatusResponse {
  is_trained: boolean;
  metadata: CausalTrainingMetrics;
}

// ----------------------------------------------------------------------------
// 🎯 Long-Term Investment Research & Portfolio Valuation Types
// ----------------------------------------------------------------------------

export interface CompoundingProjectionYear {
  year: number;
  projected_eps: number;
  projected_price: number;
  total_return_pct: number;
  expected_cagr_pct: number;
  wealth_multiplier: number;
}

export interface LongTermStockAnalysis {
  symbol: string;
  company_name: string;
  sector: string;
  industry: string;
  currency: string;
  current_price: number;
  previous_close?: number | null;
  market_cap?: number | null;
  year_high?: number | null;
  year_low?: number | null;
  drawdown_from_high_pct: number;
  cagr_3y?: number | null;
  cagr_5y?: number | null;
  // Valuation metrics
  trailing_pe: number;
  forward_pe?: number | null;
  historical_median_pe: number;
  sector_median_pe: number;
  pe_vs_median_pct: number;
  peg_ratio?: number | null;
  price_to_book?: number | null;
  ev_to_ebitda?: number | null;
  price_to_sales?: number | null;
  valuation_status: "DEEP_VALUE" | "FAIR_VALUE" | "SLIGHT_PREMIUM" | "HIGH_VALUATION" | "EXTREME_FROTH";
  valuation_label: string;
  valuation_color: "emerald" | "teal" | "amber" | "orange" | "rose";
  valuation_score: number;
  // Intrinsic valuation
  trailing_eps?: number | null;
  book_value?: number | null;
  graham_number?: number | null;
  peter_lynch_value?: number | null;
  dcf_fair_value?: number | null;
  blended_fair_value: number;
  margin_of_safety_pct: number;
  // Quality & Moat
  quality_score: number;
  roce_pct: number;
  roe_pct: number;
  debt_to_equity: number;
  current_ratio?: number | null;
  earnings_growth_pct?: number | null;
  profit_margins?: number | null;
  dividend_yield?: number | null;
  payout_ratio?: number | null;
  promoter_holding_pct?: number | null;
  institutional_holding_pct?: number | null;
  // Verdict & Strategy
  action_verdict: "STRONG_BUY" | "ACCUMULATE_ON_DIPS" | "HOLD_WAIT_DIP" | "TRIM_PROFIT" | "AVOID_FROTH";
  action_label: string;
  action_color: "emerald" | "teal" | "amber" | "orange" | "rose";
  strategy_recommendation: string;
  pros: string[];
  cons: string[];
  projections_10y: CompoundingProjectionYear[];
  analyzed_at: string;
}

export interface PortfolioHoldingInput {
  symbol: string;
  buy_price: number;
  quantity: number;
  holding_months?: number;
}

export interface AnalyzedPortfolioHolding {
  symbol: string;
  company_name: string;
  sector: string;
  quantity: number;
  buy_price: number;
  current_price: number;
  invested_amount: number;
  current_value: number;
  pnl: number;
  pnl_pct: number;
  holding_months: number;
  holding_cagr_pct: number;
  valuation_status: "DEEP_VALUE" | "FAIR_VALUE" | "SLIGHT_PREMIUM" | "HIGH_VALUATION" | "EXTREME_FROTH";
  valuation_label: string;
  valuation_color: "emerald" | "teal" | "amber" | "orange" | "rose";
  trailing_pe: number;
  historical_median_pe: number;
  pe_vs_median_pct: number;
  quality_score: number;
  margin_of_safety_pct: number;
  holding_action: "ADD_MORE" | "CONTINUE_HOLDING" | "TRIM_PROFIT" | "EXIT_REBALANCE";
  action_desc: string;
  action_badge: string;
  advice: string;
}

export interface PortfolioAnalysisResponse {
  total_holdings_count: number;
  total_invested: number;
  total_current_value: number;
  total_pnl: number;
  total_pnl_pct: number;
  portfolio_pe: number;
  portfolio_quality_score: number;
  valuation_exposure: {
    high_valuation_pct: number;
    fair_valuation_pct: number;
    deep_value_pct: number;
  };
  health_verdict: "HIGH_VALUATION_RISK" | "BALANCED_MODERATE_VALUATION" | "ATTRACTIVE_VALUATION_FORTRESS";
  health_label: string;
  health_color: "emerald" | "cyan" | "orange";
  rebalance_note: string;
  holdings: AnalyzedPortfolioHolding[];
}

export interface CuratedBasketStock {
  symbol: string;
  name: string;
  sector: string;
  pe: number;
  roce: number;
  debt_eq: number;
  status: "DEEP_VALUE" | "FAIR_VALUE" | "SLIGHT_PREMIUM" | "HIGH_VALUATION" | "EXTREME_FROTH";
}

export interface CuratedBasket {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  color: "amber" | "emerald" | "cyan" | "yellow" | "rose";
  description: string;
  stocks: CuratedBasketStock[];
}

export interface CuratedBasketsResponse {
  total_baskets: number;
  baskets: CuratedBasket[];
}

export interface IndexTradeOrder {
  index: string;
  symbol: string;
  status: "ACTIVE_SETUP" | "PENDING_CONFIRMATION" | "NO_TRADE_ZONE";
  pattern_name: string;
  timeframe: string;
  direction: "CALL_BUY (CE)" | "PUT_BUY (PE)" | "NO_TRADE";
  spot_price: number;
  recommended_strike: string;
  entry_price: number;
  entry_condition: string;
  stop_loss: number;
  target_1: number;
  target_2: number;
  risk_reward_ratio: string;
  risk_points: number;
  reward_points: number;
  confidence_pct: number;
  confluence_factors: string[];
  invalidation_reason?: string;
  timestamp: string;
  formed_time?: string;
  candle_interval?: string;
  strategy_type?: string;
  holding_period?: string;
  freshness?: string;
  pnl_points?: number;
  lifecycle_status?: string;
}

export interface GlobalBenchmarkItem {
  symbol: string;
  name: string;
  price: number;
  change: number;
  change_pct: number;
  flag: string;
  unit?: string;
}

export interface SectorBarometerItem {
  sector: string;
  global_change_pct: number;
  status: string;
  us_top_performer: string;
  india_spillover: "BULLISH" | "BEARISH" | "BULLISH_FOR_CONSUMERS" | "MILD_BULLISH" | "MIXED_TO_BULLISH" | "MARGIN_PRESSURE" | "DECOUPLED_DEFENSIVE";
  affected_stocks: string[];
  impact_summary: string;
}

export interface MediaArticleItem {
  id: string;
  source: string;
  source_icon: string;
  category: string;
  headline: string;
  summary: string;
  url: string;
  published_at: string;
  matched_symbol: string | null;
  matched_name: string | null;
  impact: "POSITIVE" | "NEGATIVE" | "NEUTRAL";
  sentiment_score: number;
}

export interface StockImpactItem {
  symbol: string;
  company_name: string;
  sector: string;
  news_source: string;
  headline: string;
  impact: "POSITIVE" | "NEGATIVE" | "NEUTRAL";
  sentiment_score: number;
  expected_move: string;
  action_call: string;
  rationale: string;
  url: string;
}

export interface OpeningBellIntelligence {
  updated_at: string;
  session_info: {
    ist_time: string;
    ist_date: string;
    session: string;
    label: string;
    badge_color: string;
  };
  executive_summary: {
    overall_sentiment: "BULLISH_RISK_ON" | "MILD_BULLISH" | "NEUTRAL_RANGEBOUND" | "BEARISH_DEFENSIVE";
    sentiment_label: string;
    sentiment_color: string;
    bias_score: number;
    narrative: string;
    audio_script: string;
    fii_dii_stance: {
      fii_bias: string;
      dii_bias: string;
      net_institutional_crores: number;
    };
    top_bullish_stocks: string[];
    top_bearish_stocks: string[];
  };
  global_markets: {
    us: GlobalBenchmarkItem[];
    uk_europe: GlobalBenchmarkItem[];
    asia: GlobalBenchmarkItem[];
    macro: GlobalBenchmarkItem[];
  };
  sector_barometer: SectorBarometerItem[];
  media_articles: MediaArticleItem[];
  stock_impact_matrix: StockImpactItem[];
  icici_direct_report?: IciciOpeningBellReport;
}

export interface IciciKeyNewsItem {
  company: string;
  symbol: string;
  sector: string;
  impact: "POSITIVE" | "NEGATIVE" | "NEUTRAL";
  impact_label: string;
  news: string;
  view: string;
}

export interface IciciKeyDevelopmentItem {
  headline: string;
  detail: string;
}

export interface IciciTechnicalCall {
  action: "BUY" | "SELL";
  symbol: string;
  name?: string;
  entry_range: string;
  target: string;
  stop_loss: string;
  call_type: string;
}

export interface IciciFundamentalPick {
  company_name: string;
  stock_code: string;
  cmp: string;
  target_price: string;
  upside_pct: string;
  cap_type: string;
}

export interface IciciEconomicIndicator {
  indicator: string;
  period: string;
  latest: string;
  prior: string;
}

export interface IciciAdrItem {
  symbol: string;
  name: string;
  close: number;
  change_pct: number;
}

export interface IciciOpeningBellReport {
  report_title: string;
  report_date: string;
  pdf_url: string;
  market_outlook: string;
  market_yesterday: string;
  key_developments: string;
  key_news: IciciKeyNewsItem[];
  key_developments_bullets?: IciciKeyDevelopmentItem[];
  nifty_technical_levels: {
    intraday_trend: string;
    short_term_trend: string;
    support_intraday: string;
    support_short_term: string;
    resistance_intraday: string;
    resistance_short_term: string;
    ema_20: string;
    ema_200: string;
  };
  technical_calls: IciciTechnicalCall[];
  fundamental_picks: IciciFundamentalPick[];
  mutual_fund_activity: {
    top_buys: string[];
    top_sells: string[];
    fii_cash_cr: number;
    dii_cash_cr: number;
  };
  economic_indicators: IciciEconomicIndicator[];
  adr_snapshot: IciciAdrItem[];
}

export interface MarketChartPatternItem {
  id: string;
  symbol: string;
  company_name: string;
  sector: string;
  cap_category: string;
  pattern_id: string;
  pattern_name: string;
  pattern_icon: string;
  direction: "BULLISH" | "BEARISH";
  status: "CONFIRMED_BREAKOUT" | "FORMING";
  timeframe: "15m" | "1h" | "1d";
  horizon: "INTRADAY" | "HOURLY_SWING" | "MULTI_DAY_SWING";
  cmp: number;
  change_pct: number;
  breakout_price: number;
  target_price: number;
  stop_loss: number;
  invalidation_price: number;
  invalidation_thesis: string;
  return_pct: number;
  rr_ratio: string;
  risk_reward_num: number;
  breakout_vol_ratio: number;
  buyer_bias_pct: number;
  seller_bias_pct: number;
  setup_grade: "A+" | "A" | "B" | "C";
  grade_confluences: string[];
  historical_winrate: number;
  svg_shape: string;
  timestamp_ist: string;
  session_date: string;
  summary: string;
}

export interface MarketChartPatternResponse {
  timeframe: string;
  scanned_stocks_count: number;
  total_patterns_detected: number;
  confirmed_breakouts_count: number;
  forming_count: number;
  bullish_count: number;
  bearish_count: number;
  elite_grade_count: number;
  patterns: MarketChartPatternItem[];
  ist_time: string;
  ist_date: string;
  updated_at: string;
  disclaimer: string;
}

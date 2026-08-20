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
  standardizedPrice?: number;
  normalizedPrice?: number;
  dayHigh?: number | null;
  dayLow?: number | null;
  volume?: number;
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
  shortSymbol: string;
  name: string;
  color: string;
  currentReturn: number;
  data: number[];
  rawPrices?: number[];
}

export interface SectorTimeseriesResponse {
  sector: string;
  indexSymbol?: string;
  period: string;
  timestamps: string[];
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




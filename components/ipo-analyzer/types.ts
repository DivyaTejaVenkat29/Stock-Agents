// IPO Analyzer TypeScript types — Mainboard IPOs only

export interface IPOData {
  id: number;
  company_name: string;
  symbol: string | null;
  sector: string | null;
  segment?: "MAINBOARD" | "SME" | string;
  category?: "LARGE_CAP" | "MID_CAP" | "SMALL_CAP" | "SME" | string;
  status: "UPCOMING" | "OPEN" | "CLOSED" | "LISTED";
  business_summary?: string | null;
  key_products_services?: string[] | null;
  target_markets_clients?: string | null;
  issue_price_min: number | null;
  issue_price_max: number | null;
  lot_size: number | null;
  issue_size_cr: number | null;
  fresh_issue_cr: number | null;
  ofs_size_cr: number | null;
  gmp_amount: number;
  gmp_percentage: number;
  qib_subscription: number;
  nii_subscription: number;
  rii_subscription: number;
  total_subscription: number;
  pe_ratio: number | null;
  industry_pe: number | null;
  revenue_growth_pct: number | null;
  profit_margin_pct: number | null;
  ronw_pct: number | null;
  pat_cr: number | null;
  historical_financials?: HistoricalFinancial[];
  roce_pct?: number | null;
  debt_to_equity?: number | null;
  promoter_holding_pre_pct?: number | null;
  promoter_holding_post_pct?: number | null;
  open_date: string | null;
  close_date: string | null;
  listing_date: string | null;
  updated_at: string | null;
  strengths: string[];
  risks: string[];
  llm_summary: string | null;
  // AI scoring (added by /api/ipo/mainboard)
  ai_score?: number;
  ai_verdict?: IPOVerdict;
  listing_potential?: number;
  longterm_quality?: number;
  // Apply/post recs from Agent 5
  apply_recommendation: string;
  post_ipo_buy_recommendation: string;
  expected_listing_gain_pct: number;
  conviction_score: number;
  screener_url?: string | null;
  chittorgarh_url?: string | null;
  zerodha_url?: string | null;
  prospectus_pdf_url?: string | null;
  logo_url?: string | null;
  anchor_lockin_30d?: string | null;
  anchor_lockin_90d?: string | null;
  upi_mandate_deadline?: string | null;
  zerodha_schedule?: Record<string, string>;
  data_source?: string | null;
  source?: string | null;
  mcap_cr?: number | null;
  roe_pct?: number | null;
  face_value?: number | null;
  listing_at?: string | null;
  objects_of_issue?: Array<{ object: string; amount_cr: number }>;
  broker_recommendations?: { subscribe: number; may_apply: number; neutral: number; avoid: number };
  lead_managers?: string[];
  registrar?: string | null;
}

export interface HistoricalFinancial {
  year: string;
  revenue_cr: number;
  pat_cr: number;
  ebitda_margin_pct: number;
}

export type IPOVerdict =
  | "SUBSCRIBE"
  | "SUBSCRIBE_WITH_CAUTION"
  | "LISTING_GAINS_ONLY"
  | "AVOID";

export interface IPOScoreBreakdown {
  category: string;
  score: number;
  max: number;
  view: string;
}

export interface FinancialQualityBreakdown {
  metric: string;
  score: number;
  max: number;
}

export interface RiskItem {
  category: string;
  level: "LOW" | "MEDIUM" | "HIGH";
  explanation: string;
}

export interface RedFlag {
  flag: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  detail: string;
}

export interface ListingScenario {
  name: string;
  listing_price: number;
  gain_per_share: number;
  gain_pct: number;
  profit_per_lot: number;
}

export interface InvestorSuitability {
  type: string;
  recommendation: "SUBSCRIBE" | "AVOID" | "WAIT";
  explanation: string;
}

export interface IPOMLPrediction {
  company_name: string;
  symbol: string | null;
  predicted_verdict: IPOVerdict | string;
  confidence_pct: number;
  predicted_listing_gain_pct: number;
  win_probability_pct: number;
  verdict_probabilities: Record<string, number>;
  key_drivers: string[];
  model_version: string;
}

export interface IPOModelMetrics {
  model_type: string;
  last_trained_at: string;
  total_samples: number;
  cross_val_accuracy_pct: number;
  overall_accuracy_pct: number;
  directional_win_rate_pct: number;
  portfolio_return_pct: number;
  cumulative_pnl_inr: number;
  verdict_stats: Record<
    string,
    {
      total: number;
      correct_profitable?: number;
      correct_loss_prevented?: number;
      avg_gain: number;
      win_rate_pct: number;
    }
  >;
  feature_importance: Array<{
    feature: string;
    importance_pct: number;
  }>;
  top_drivers: string[];
  sample_records?: Array<{
    company_name: string;
    sector?: string;
    optimal_verdict: string;
    actual_listing_gain_pct: number;
    gmp_pct: number;
    total_subscription: number;
  }>;
}

export interface IPODetailData extends IPOData {
  score: {
    overall_score: number;
    verdict: IPOVerdict;
    listing_potential: number;
    longterm_quality: number;
    breakdown: IPOScoreBreakdown[];
    financial_quality: {
      total: number;
      max: number;
      breakdown: FinancialQualityBreakdown[];
    };
    valuation: {
      market_cap_cr: number | null;
      pe_ratio: number | null;
      industry_pe: number | null;
      eps: number | null;
      pb_ratio: number | null;
      verdict: string;
      valuation_score: number;
      explanation: string;
    };
    risk_dashboard: {
      risks: RiskItem[];
      high_count: number;
      medium_count: number;
      low_count: number;
      risk_score: number;
    };
    listing_scenarios: {
      scenarios: ListingScenario[];
      disclaimer: string;
    };
    red_flags: RedFlag[];
    investor_suitability: InvestorSuitability[];
  };
  ai_explanation: string;
  ml_prediction?: IPOMLPrediction | null;
  use_of_proceeds: {
    fresh_issue_cr: number;
    ofs_cr: number;
    ofs_pct: number;
    verdict: string;
    explanation: string;
  };
}

export interface CalendarEvent {
  id?: number;
  date: string;
  type: "IPO Opens" | "IPO Closes" | "Allotment" | "Refund" | "Demat Credit" | "Listing" | string;
  company: string;
  symbol?: string | null;
  sector?: string | null;
  color: string;
  category?: string;
  segment?: "MAINBOARD" | "SME" | string;
  listing_at?: string;
  status?: string;
  issue_price?: string | null;
  lot_size?: number | null;
  issue_size_cr?: number | null;
  fresh_issue_cr?: number | null;
  ofs_size_cr?: number | null;
  gmp_amount?: number | null;
  gmp_percentage?: number | null;
  open_date?: string | null;
  close_date?: string | null;
  allotment_date?: string | null;
  refund_date?: string | null;
  demat_date?: string | null;
  listing_date?: string | null;
  registrar?: string | null;
  guidance?: string | null;
  total_subscription?: number | null;
  qib_subscription?: number | null;
  nii_subscription?: number | null;
  rii_subscription?: number | null;
  pe_ratio?: number | null;
  industry_pe?: number | null;
  apply_recommendation?: string | null;
  ai_score?: number | null;
  ai_verdict?: IPOVerdict | string | null;
  llm_summary?: string | null;
}

export const VERDICT_CONFIG: Record<
  IPOVerdict,
  { label: string; emoji: string; color: string; bgClass: string; borderClass: string; textClass: string }
> = {
  SUBSCRIBE: {
    label: "SUBSCRIBE",
    emoji: "🟢",
    color: "emerald",
    bgClass: "bg-emerald-500/15",
    borderClass: "border-emerald-500/40",
    textClass: "text-emerald-400",
  },
  SUBSCRIBE_WITH_CAUTION: {
    label: "SUBSCRIBE WITH CAUTION",
    emoji: "🟡",
    color: "amber",
    bgClass: "bg-amber-500/15",
    borderClass: "border-amber-500/40",
    textClass: "text-amber-400",
  },
  LISTING_GAINS_ONLY: {
    label: "LISTING GAINS ONLY",
    emoji: "🟠",
    color: "orange",
    bgClass: "bg-orange-500/15",
    borderClass: "border-orange-500/40",
    textClass: "text-orange-400",
  },
  AVOID: {
    label: "AVOID",
    emoji: "🔴",
    color: "red",
    bgClass: "bg-rose-500/15",
    borderClass: "border-rose-500/40",
    textClass: "text-rose-400",
  },
};

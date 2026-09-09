"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  DollarSign,
  ExternalLink,
  FileText,
  Info,
  Layers,
  RefreshCw,
  Scale,
  Shield,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import type { IPODetailData, IPOVerdict } from "./types";
import { VERDICT_CONFIG } from "./types";
import AppShell from "@/components/AppShell";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type TabId = "overview" | "financials" | "valuation" | "details" | "subscription" | "gmp" | "risks" | "peers";

const TABS: { id: TabId; label: string; icon: typeof BarChart3 }[] = [
  { id: "overview", label: "Overview", icon: Target },
  { id: "financials", label: "Financials", icon: BarChart3 },
  { id: "valuation", label: "Valuation", icon: Scale },
  { id: "details", label: "IPO Details", icon: Layers },
  { id: "subscription", label: "Subscription", icon: Users },
  { id: "gmp", label: "GMP", icon: TrendingUp },
  { id: "risks", label: "Risks", icon: ShieldAlert },
  { id: "peers", label: "Peers", icon: ArrowUpRight },
];

interface IpoDetailPageProps {
  ipoId: number;
}

export default function IpoDetailPage({ ipoId }: IpoDetailPageProps) {
  const router = useRouter();
  const [data, setData] = useState<IPODetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  const toggleSection = (key: string) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    const fetchDetail = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/ipo/${ipoId}/analysis`);
        if (res.ok) {
          setData(await res.json());
        }
      } catch (err) {
        console.error("Error fetching IPO detail:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [ipoId]);

  if (loading) {
    return (
      <AppShell symbol="RELIANCE.NS" onSearch={(sym) => router.push(`/?symbol=${encodeURIComponent(sym)}`)}>
        <div className="flex h-96 items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <RefreshCw className="h-8 w-8 animate-spin text-blue-400" />
            <span className="text-sm font-mono text-muted-foreground">Loading Mainboard IPO Analysis...</span>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!data) {
    return (
      <AppShell symbol="RELIANCE.NS" onSearch={(sym) => router.push(`/?symbol=${encodeURIComponent(sym)}`)}>
        <div className="flex h-96 items-center justify-center">
          <div className="text-center">
            <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-foreground font-medium">IPO not found</p>
            <button
              type="button"
              onClick={() => router.push("/ipo-analyzer")}
              className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white"
            >
              Back to IPO Analyzer
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const score = data.score;
  const verdict = score.verdict as IPOVerdict;
  const vConfig = VERDICT_CONFIG[verdict] || VERDICT_CONFIG.SUBSCRIBE_WITH_CAUTION;
  const maxP = data.issue_price_max || 0;
  const minP = data.issue_price_min || 0;
  const lot = data.lot_size || 0;

  return (
    <AppShell
      symbol={data.symbol || "RELIANCE.NS"}
      onSearch={(sym) => router.push(`/?symbol=${encodeURIComponent(sym)}`)}
    >
      <div className="space-y-6">
        {/* Navigation / Header Strip */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/60 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push("/ipo-analyzer")}
              className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-mono text-muted-foreground hover:text-foreground hover:bg-surface-3 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to IPOs</span>
            </button>
            <div className="h-4 w-px bg-border" />
            <div>
              <h1 className="font-mono text-base sm:text-lg font-bold text-foreground flex items-center gap-2 flex-wrap">
                <span>{data.company_name}</span>
                <span className="rounded bg-blue-500/15 px-2 py-0.5 text-[10px] font-mono text-blue-400 border border-blue-500/30 uppercase">
                  MAINBOARD · NSE/BSE
                </span>
                {data.screener_url && (
                  <a
                    href={data.screener_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded bg-blue-500/10 px-2 py-0.5 text-[10px] font-mono font-medium text-blue-400 hover:text-blue-300 hover:bg-blue-500/20 border border-blue-500/25 transition-all"
                  >
                    <span>Screener.in</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
              </h1>
              <p className="text-[11px] text-muted-foreground font-mono">
                Sector: {data.sector || "Indian Equities"}
              </p>
            </div>
          </div>
          <div className={`rounded-lg ${vConfig.bgClass} border ${vConfig.borderClass} px-3 py-1.5 self-start sm:self-auto`}>
            <span className={`font-mono text-xs font-bold ${vConfig.textClass}`}>
              {vConfig.emoji} {score.overall_score}/100
            </span>
          </div>
        </div>

        {/* Hero Section: Verdict + Key Info */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Verdict Card */}
          <div className={`rounded-xl border ${vConfig.borderClass} ${vConfig.bgClass} p-5 lg:col-span-2`}>
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground block mb-1">
              AI IPO Verdict
            </span>
            <div className={`font-mono text-xl font-black ${vConfig.textClass} mb-2`}>
              {vConfig.emoji} {vConfig.label}
            </div>
            <div className="flex items-center gap-6 mb-3 text-xs font-mono">
              <div>
                <span className="text-muted-foreground block text-[10px]">Overall Score</span>
                <span className={`text-lg font-black ${vConfig.textClass}`}>
                  {score.overall_score}<span className="text-xs text-muted-foreground">/100</span>
                </span>
              </div>
              <div className="h-8 w-px bg-border" />
              <div>
                <span className="text-muted-foreground block text-[10px]">Listing Gain Potential</span>
                <span className={`text-lg font-black ${score.listing_potential >= 60 ? "text-emerald-400" : score.listing_potential >= 40 ? "text-amber-400" : "text-rose-400"}`}>
                  {score.listing_potential}<span className="text-xs text-muted-foreground">/100</span>
                </span>
              </div>
              <div className="h-8 w-px bg-border" />
              <div>
                <span className="text-muted-foreground block text-[10px]">Long-Term Quality</span>
                <span className={`text-lg font-black ${score.longterm_quality >= 60 ? "text-emerald-400" : score.longterm_quality >= 40 ? "text-amber-400" : "text-rose-400"}`}>
                  {score.longterm_quality}<span className="text-xs text-muted-foreground">/100</span>
                </span>
              </div>
            </div>
            <p className="text-xs text-foreground/80 leading-relaxed">{data.ai_explanation}</p>
          </div>

          {/* Key Info Card */}
          <div className="rounded-xl border border-border bg-surface-1 p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div>
                <span className="text-[10px] text-muted-foreground block">Price Band</span>
                <span className="font-bold text-foreground">{minP > 0 ? `₹${minP} – ₹${maxP}` : "N/A"}</span>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground block">Lot Size</span>
                <span className="font-bold text-foreground">{lot > 0 ? lot : "N/A"}</span>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground block">Min Investment</span>
                <span className="font-bold text-foreground">
                  {maxP > 0 && lot > 0 ? `₹${(maxP * lot).toLocaleString("en-IN")}` : "N/A"}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground block">Issue Size</span>
                <span className="font-bold text-foreground">
                  {data.issue_size_cr ? `₹${data.issue_size_cr.toLocaleString("en-IN")} Cr` : "N/A"}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground block">GMP</span>
                <span className={`font-bold ${data.gmp_amount > 0 ? "text-emerald-400" : data.gmp_amount < 0 ? "text-rose-400" : "text-muted-foreground"}`}>
                  {data.gmp_amount !== 0 ? `₹${data.gmp_amount} (${data.gmp_percentage}%)` : "N/A"}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground block">Subscription</span>
                <span className="font-bold text-foreground">
                  {data.total_subscription > 0 ? `${data.total_subscription}×` : "N/A"}
                </span>
              </div>
            </div>
            <div className="pt-2 border-t border-border/50 text-[10px] text-muted-foreground font-mono">
              {data.updated_at
                ? `Last updated: ${new Date(data.updated_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} IST`
                : ""}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 terminal-scroll border-b border-border/60">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-xs font-mono font-medium transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? "bg-surface-1 text-blue-300 border border-border border-b-0 -mb-px"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div className="rounded-xl border border-border bg-surface-1/90 backdrop-blur-md p-5">
          {activeTab === "overview" && <OverviewTab data={data} />}
          {activeTab === "financials" && <FinancialsTab data={data} />}
          {activeTab === "valuation" && <ValuationTab data={data} />}
          {activeTab === "details" && <DetailsTab data={data} />}
          {activeTab === "subscription" && <SubscriptionTab data={data} />}
          {activeTab === "gmp" && <GmpTab data={data} />}
          {activeTab === "risks" && <RisksTab data={data} />}
          {activeTab === "peers" && <PeersTab data={data} />}
        </div>

        {/* Final Decision Card */}
        <FinalDecisionCard data={data} />

        {/* IPO Calculator */}
        <IpoCalculator maxPrice={maxP} lotSize={lot} />

        {/* Disclaimer */}
        <div className="rounded-lg border border-border/50 bg-surface-2/40 p-4 text-[11px] text-muted-foreground font-mono leading-relaxed">
          <p>
            <strong>Disclaimer:</strong> This analyzer is for informational and educational purposes only.
            IPO investments involve market risk. GMP is unofficial and does not guarantee listing performance.
            AI-generated analysis is not personalized investment advice. Investors should review the official
            RHP/DRHP and exchange filings before making investment decisions.
          </p>
        </div>
      </div>
    </AppShell>
  );
}


// ═══════════════════════════════════════════════════════════════════════
// Tab Components
// ═══════════════════════════════════════════════════════════════════════

function OverviewTab({ data }: { data: IPODetailData }) {
  const score = data.score;
  const verdict = score.verdict as IPOVerdict;
  const vConfig = VERDICT_CONFIG[verdict] || VERDICT_CONFIG.SUBSCRIBE_WITH_CAUTION;

  return (
    <div className="space-y-6">
      {/* Decision Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Why Consider */}
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
          <h4 className="font-mono text-xs font-bold text-emerald-400 flex items-center gap-1.5 uppercase tracking-wider">
            <CheckCircle2 className="h-4 w-4" /> Why Consider
          </h4>
          <ul className="space-y-1.5 text-xs text-foreground/90">
            {(data.strengths || []).slice(0, 5).map((str, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <span className="text-emerald-400 mt-0.5">✓</span>
                <span>{str}</span>
              </li>
            ))}
            {(!data.strengths || data.strengths.length === 0) && (
              <li className="text-muted-foreground">N/A — Data unavailable</li>
            )}
          </ul>
        </div>

        {/* Key Risks */}
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-4 space-y-2">
          <h4 className="font-mono text-xs font-bold text-rose-400 flex items-center gap-1.5 uppercase tracking-wider">
            <AlertCircle className="h-4 w-4" /> Key Risks
          </h4>
          <ul className="space-y-1.5 text-xs text-foreground/90">
            {(data.risks || []).slice(0, 7).map((risk, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <span className="text-rose-400 mt-0.5">⚠</span>
                <span>{risk}</span>
              </li>
            ))}
            {(!data.risks || data.risks.length === 0) && (
              <li className="text-muted-foreground">N/A — Data unavailable</li>
            )}
          </ul>
        </div>
      </div>

      {/* Listing Gain Scenarios */}
      <div>
        <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <Target className="h-3.5 w-3.5 text-blue-400" />
          Listing Gain Scenarios
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {score.listing_scenarios.scenarios.map((s) => {
            const isPositive = s.gain_pct >= 0;
            return (
              <div
                key={s.name}
                className={`rounded-lg border p-3 text-xs font-mono ${
                  s.name === "Base Case"
                    ? "border-blue-500/40 bg-blue-500/10"
                    : s.name === "Bull Case"
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "border-rose-500/30 bg-rose-500/5"
                }`}
              >
                <span className="text-[10px] text-muted-foreground uppercase block">{s.name}</span>
                <span className={`text-lg font-black block mt-1 ${isPositive ? "text-emerald-400" : "text-rose-400"}`}>
                  ₹{s.listing_price}
                </span>
                <div className="mt-1.5 space-y-0.5 text-muted-foreground">
                  <div>
                    Gain/Share:{" "}
                    <span className={isPositive ? "text-emerald-400" : "text-rose-400"}>
                      {isPositive ? "+" : ""}₹{s.gain_per_share}
                    </span>
                  </div>
                  <div>
                    Return:{" "}
                    <span className={isPositive ? "text-emerald-400" : "text-rose-400"}>
                      {isPositive ? "+" : ""}{s.gain_pct}%
                    </span>
                  </div>
                  <div>
                    P/L per Lot:{" "}
                    <span className={`font-bold ${isPositive ? "text-emerald-400" : "text-rose-400"}`}>
                      {isPositive ? "+" : ""}₹{s.profit_per_lot.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[10px] text-muted-foreground font-mono italic">
          {score.listing_scenarios.disclaimer}
        </p>
      </div>

      {/* Investor Suitability */}
      <div>
        <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-purple-400" />
          Investor Suitability
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {score.investor_suitability.map((s) => {
            const recColor =
              s.recommendation === "SUBSCRIBE"
                ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/30"
                : s.recommendation === "WAIT"
                ? "text-amber-400 bg-amber-500/10 border-amber-500/30"
                : "text-rose-400 bg-rose-500/10 border-rose-500/30";
            return (
              <div key={s.type} className={`rounded-lg border p-3 text-xs font-mono ${recColor}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-foreground">{s.type}</span>
                  <span className="font-black uppercase">{s.recommendation}</span>
                </div>
                <p className="text-foreground/70 text-[11px]">{s.explanation}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* IPO Score Breakdown */}
      <div>
        <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <BarChart3 className="h-3.5 w-3.5 text-cyan-400" />
          IPO Score Breakdown
        </h4>
        <div className="space-y-2">
          {score.breakdown.map((item) => {
            const pct = (item.score / item.max) * 100;
            const color =
              pct >= 70 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-rose-500";
            return (
              <div key={item.category} className="flex items-center gap-3 text-xs font-mono">
                <span className="text-muted-foreground w-36 text-right">{item.category}</span>
                <div className="flex-1 h-2 bg-surface-3 rounded-full overflow-hidden">
                  <div className={`h-full ${color} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
                </div>
                <span className="text-foreground font-bold w-12">
                  {item.score}/{item.max}
                </span>
                <span className={`w-16 text-[10px] ${pct >= 70 ? "text-emerald-400" : pct >= 50 ? "text-amber-400" : "text-rose-400"}`}>
                  {item.view}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}


function FinancialsTab({ data }: { data: IPODetailData }) {
  const fq = data.score.financial_quality;
  const historical = data.historical_financials || [];

  return (
    <div className="space-y-6">
      {/* Key Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
        {[
          { label: "Revenue Growth", value: data.revenue_growth_pct != null ? `${data.revenue_growth_pct}% YoY` : "N/A", positive: (data.revenue_growth_pct || 0) > 0 },
          { label: "PAT Margin", value: data.profit_margin_pct != null ? `${data.profit_margin_pct}%` : "N/A", positive: (data.profit_margin_pct || 0) > 0 },
          { label: "ROE/RONW", value: data.ronw_pct != null ? `${data.ronw_pct}%` : "N/A", positive: (data.ronw_pct || 0) > 12 },
          { label: "ROCE", value: data.roce_pct != null ? `${data.roce_pct}%` : "N/A", positive: (data.roce_pct || 0) > 12 },
          { label: "PAT", value: data.pat_cr != null ? `₹${data.pat_cr} Cr` : "N/A", positive: (data.pat_cr || 0) > 0 },
          { label: "Debt/Equity", value: data.debt_to_equity != null ? `${data.debt_to_equity}x` : "N/A", positive: (data.debt_to_equity || 1) < 0.5 },
          { label: "P/E", value: data.pe_ratio != null ? `${data.pe_ratio}x` : "N/A", positive: null },
          { label: "Industry P/E", value: data.industry_pe != null ? `${data.industry_pe}x` : "N/A", positive: null },
        ].map((m) => (
          <div key={m.label} className="rounded-lg border border-border bg-surface-2/60 p-3">
            <span className="text-[10px] text-muted-foreground block">{m.label}</span>
            <span className={`font-bold text-sm ${m.positive === true ? "text-emerald-400" : m.positive === false ? "text-rose-400" : "text-foreground"}`}>
              {m.value}
            </span>
          </div>
        ))}
      </div>

      {/* Financial Quality Score */}
      <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-4">
        <h4 className="font-mono text-xs font-bold text-cyan-400 uppercase tracking-wider mb-3">
          Financial Quality Score: {fq.total}/{fq.max}
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {fq.breakdown.map((item) => (
            <div key={item.metric} className="rounded-lg border border-border bg-surface-2/60 p-2.5 text-xs font-mono">
              <span className="text-muted-foreground text-[10px] block">{item.metric}</span>
              <div className="flex items-center gap-2 mt-1">
                <div className="flex-1 h-1.5 bg-surface-3 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.score >= 8 ? "bg-emerald-500" : item.score >= 5 ? "bg-amber-500" : "bg-rose-500"}`}
                    style={{ width: `${(item.score / item.max) * 100}%` }}
                  />
                </div>
                <span className="font-bold text-foreground">{item.score}/{item.max}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Historical Financials Table */}
      {historical.length > 0 && (
        <div>
          <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider mb-3">
            Historical Performance
          </h4>
          <div className="overflow-x-auto rounded-lg border border-border bg-surface-2/80 text-xs">
            <table className="w-full text-left font-mono">
              <thead className="bg-surface-3/80 text-muted-foreground border-b border-border/70">
                <tr>
                  <th className="px-3 py-2.5">Fiscal Year</th>
                  <th className="px-3 py-2.5 text-right">Revenue (₹ Cr)</th>
                  <th className="px-3 py-2.5 text-right">PAT (₹ Cr)</th>
                  <th className="px-3 py-2.5 text-right">EBITDA Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 text-foreground">
                {historical.map((h, i) => (
                  <tr key={i} className="hover:bg-surface-3/40 transition-colors">
                    <td className="px-3 py-2.5 font-bold">{h.year}</td>
                    <td className="px-3 py-2.5 text-right">₹{h.revenue_cr?.toLocaleString("en-IN")}</td>
                    <td className={`px-3 py-2.5 text-right font-bold ${h.pat_cr >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {h.pat_cr >= 0 ? "+" : ""}₹{h.pat_cr?.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2.5 text-right text-cyan-300">{h.ebitda_margin_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Revenue Chart */}
          <div className="mt-4 h-48 rounded-lg border border-border bg-surface-2/60 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={historical}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="year" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #1e293b", borderRadius: "8px", fontSize: "11px" }}
                  labelStyle={{ color: "#f8fafc" }}
                />
                <Bar dataKey="revenue_cr" fill="#38bdf8" radius={[4, 4, 0, 0]} name="Revenue (₹ Cr)" />
                <Bar dataKey="pat_cr" fill="#22c55e" radius={[4, 4, 0, 0]} name="PAT (₹ Cr)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}


function ValuationTab({ data }: { data: IPODetailData }) {
  const val = data.score.valuation;
  const verdictColor =
    val.verdict === "ATTRACTIVE" ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/30" :
    val.verdict === "FAIR" ? "text-amber-400 bg-amber-500/10 border-amber-500/30" :
    val.verdict === "EXPENSIVE" ? "text-orange-400 bg-orange-500/10 border-orange-500/30" :
    "text-rose-400 bg-rose-500/10 border-rose-500/30";

  return (
    <div className="space-y-6">
      {/* Valuation Verdict */}
      <div className={`rounded-lg border p-4 ${verdictColor}`}>
        <span className="text-[10px] font-mono uppercase tracking-wider block mb-1">Valuation Verdict</span>
        <span className="font-mono text-xl font-black block">{val.verdict?.replace("_", " ") || "N/A"}</span>
        <p className="mt-2 text-xs text-foreground/80 leading-relaxed">{val.explanation}</p>
      </div>

      {/* Valuation Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
        {[
          { label: "Market Cap (Est.)", value: val.market_cap_cr ? `₹${val.market_cap_cr.toLocaleString("en-IN")} Cr` : "N/A" },
          { label: "P/E Ratio", value: val.pe_ratio ? `${val.pe_ratio}×` : "N/A" },
          { label: "Industry P/E", value: val.industry_pe ? `${val.industry_pe}×` : "N/A" },
          { label: "P/B Ratio", value: val.pb_ratio ? `${val.pb_ratio}×` : "N/A" },
          { label: "EPS (Est.)", value: val.eps ? `₹${val.eps}` : "N/A" },
        ].map((m) => (
          <div key={m.label} className="rounded-lg border border-border bg-surface-2/60 p-3">
            <span className="text-[10px] text-muted-foreground block">{m.label}</span>
            <span className="font-bold text-foreground">{m.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}


function DetailsTab({ data }: { data: IPODetailData }) {
  const up = data.use_of_proceeds;
  const verdictColor =
    up.verdict === "POSITIVE" ? "text-emerald-400" :
    up.verdict === "NEUTRAL" ? "text-amber-400" :
    "text-rose-400";

  return (
    <div className="space-y-6">
      {/* Issue Structure */}
      <div>
        <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider mb-3">
          Issue Structure
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
          <div className="rounded-lg border border-border bg-surface-2 p-3">
            <span className="text-[10px] text-muted-foreground block">Total Issue Size</span>
            <span className="font-bold text-foreground text-lg">
              {data.issue_size_cr ? `₹${data.issue_size_cr.toLocaleString("en-IN")} Cr` : "N/A"}
            </span>
          </div>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
            <span className="text-[10px] text-emerald-400 block">Fresh Issue</span>
            <span className="font-bold text-emerald-400 text-lg">
              {up.fresh_issue_cr > 0 ? `₹${up.fresh_issue_cr.toLocaleString("en-IN")} Cr` : "N/A"}
            </span>
            <span className="text-[10px] text-muted-foreground block mt-1">
              Money raised by the company for growth
            </span>
          </div>
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
            <span className="text-[10px] text-amber-400 block">Offer for Sale (OFS)</span>
            <span className="font-bold text-amber-400 text-lg">
              {up.ofs_cr > 0 ? `₹${up.ofs_cr.toLocaleString("en-IN")} Cr` : "N/A"}
            </span>
            <span className="text-[10px] text-muted-foreground block mt-1">
              {up.ofs_pct > 0 ? `${up.ofs_pct}% of issue — money to selling shareholders` : "Money received by selling shareholders"}
            </span>
          </div>
        </div>
      </div>

      {/* Use of Proceeds Verdict */}
      <div className={`rounded-lg border border-border bg-surface-2/60 p-4`}>
        <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider mb-2">
          Use of Proceeds Verdict
        </h4>
        <span className={`font-mono font-bold text-sm ${verdictColor}`}>{up.verdict}</span>
        <p className="text-xs text-foreground/80 mt-1">{up.explanation}</p>
      </div>

      {/* Promoter Holdings */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
        <div className="rounded-lg border border-border bg-surface-2 p-3">
          <span className="text-[10px] text-muted-foreground block">Pre-IPO Promoter Holding</span>
          <span className="font-bold text-foreground text-lg">
            {data.promoter_holding_pre_pct != null ? `${data.promoter_holding_pre_pct}%` : "N/A"}
          </span>
        </div>
        <div className="rounded-lg border border-border bg-surface-2 p-3">
          <span className="text-[10px] text-muted-foreground block">Post-IPO Promoter Holding</span>
          <span className="font-bold text-foreground text-lg">
            {data.promoter_holding_post_pct != null ? `${data.promoter_holding_post_pct}%` : "N/A"}
          </span>
          {data.promoter_holding_pre_pct != null && data.promoter_holding_post_pct != null && (
            <span className="text-[10px] text-amber-400 block mt-1">
              Dilution: {(data.promoter_holding_pre_pct - data.promoter_holding_post_pct).toFixed(1)}%
            </span>
          )}
        </div>
      </div>
    </div>
  );
}


function SubscriptionTab({ data }: { data: IPODetailData }) {
  const categories = [
    { label: "Overall", value: data.total_subscription },
    { label: "QIB (Institutional)", value: data.qib_subscription },
    { label: "NII/HNI", value: data.nii_subscription },
    { label: "Retail (RII)", value: data.rii_subscription },
  ];

  return (
    <div className="space-y-6">
      {/* Subscription Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {categories.map((cat) => (
          <div key={cat.label} className="rounded-lg border border-border bg-surface-2/60 p-3 text-center">
            <span className="text-[10px] font-mono text-muted-foreground block">{cat.label}</span>
            <span className={`font-mono text-xl font-black block mt-1 ${
              cat.value >= 3 ? "text-emerald-400" : cat.value >= 1 ? "text-amber-400" : "text-muted-foreground"
            }`}>
              {cat.value > 0 ? `${cat.value}×` : "N/A"}
            </span>
          </div>
        ))}
      </div>

      {/* Allotment Note */}
      <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-4 text-xs font-mono">
        <div className="flex items-start gap-2">
          <Info className="h-4 w-4 text-blue-400 mt-0.5 flex-shrink-0" />
          <div>
            <span className="font-bold text-blue-300 block mb-1">Allotment Note</span>
            <p className="text-foreground/80 leading-relaxed">
              Actual allotment depends on the applicable IPO allotment mechanism (proportional for QIB/NII,
              lottery for retail if oversubscribed). Simple 1 ÷ subscription does not accurately reflect
              allotment probability. This is a model-based estimate, not guaranteed.
            </p>
          </div>
        </div>
      </div>

      {data.updated_at && (
        <p className="text-[10px] text-muted-foreground font-mono">
          Last updated: {new Date(data.updated_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} IST
        </p>
      )}
    </div>
  );
}


function GmpTab({ data }: { data: IPODetailData }) {
  const maxP = data.issue_price_max || 0;
  const gmp = data.gmp_amount || 0;
  const estimatedListing = maxP + gmp;
  const gmpPremium = maxP > 0 ? ((gmp / maxP) * 100).toFixed(1) : "0.0";

  return (
    <div className="space-y-6">
      {/* GMP Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className={`rounded-lg border p-4 text-center ${
          gmp > 0 ? "border-emerald-500/30 bg-emerald-500/5" : gmp < 0 ? "border-rose-500/30 bg-rose-500/5" : "border-border bg-surface-2/60"
        }`}>
          <span className="text-[10px] font-mono text-muted-foreground block">Current GMP</span>
          <span className={`font-mono text-2xl font-black block mt-1 ${
            gmp > 0 ? "text-emerald-400" : gmp < 0 ? "text-rose-400" : "text-muted-foreground"
          }`}>
            {gmp !== 0 ? `₹${gmp}` : "N/A"}
          </span>
        </div>
        <div className="rounded-lg border border-border bg-surface-2/60 p-4 text-center">
          <span className="text-[10px] font-mono text-muted-foreground block">Estimated Listing Price</span>
          <span className="font-mono text-2xl font-black text-foreground block mt-1">
            {gmp !== 0 && maxP > 0 ? `₹${estimatedListing}` : "N/A"}
          </span>
          <span className="text-[10px] font-mono text-muted-foreground">IPO Price + GMP</span>
        </div>
        <div className="rounded-lg border border-border bg-surface-2/60 p-4 text-center">
          <span className="text-[10px] font-mono text-muted-foreground block">GMP Premium</span>
          <span className={`font-mono text-2xl font-black block mt-1 ${
            gmp > 0 ? "text-emerald-400" : gmp < 0 ? "text-rose-400" : "text-muted-foreground"
          }`}>
            {gmp !== 0 ? `${gmpPremium}%` : "N/A"}
          </span>
        </div>
      </div>

      {/* GMP Disclaimer */}
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-xs font-mono">
        <div className="flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400 mt-0.5 flex-shrink-0" />
          <div>
            <span className="font-bold text-amber-300 block mb-1">GMP Disclaimer</span>
            <p className="text-foreground/80 leading-relaxed">
              GMP (Grey Market Premium) is an unofficial grey-market indicator and does not guarantee
              the actual listing price. GMP can change rapidly and may not reflect the final listing outcome.
              Do not base investment decisions solely on GMP.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}


function RisksTab({ data }: { data: IPODetailData }) {
  const rd = data.score.risk_dashboard;
  const redFlags = data.score.red_flags;

  const levelColors = {
    LOW: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
    MEDIUM: "text-amber-400 bg-amber-500/10 border-amber-500/30",
    HIGH: "text-rose-400 bg-rose-500/10 border-rose-500/30",
  };

  return (
    <div className="space-y-6">
      {/* Risk Summary */}
      <div className="flex items-center gap-4 text-xs font-mono">
        <span className="text-emerald-400">🟢 LOW: {rd.low_count}</span>
        <span className="text-amber-400">🟡 MEDIUM: {rd.medium_count}</span>
        <span className="text-rose-400">🔴 HIGH: {rd.high_count}</span>
      </div>

      {/* Risk Dashboard */}
      <div className="space-y-2">
        {rd.risks.map((risk) => (
          <div
            key={risk.category}
            className={`rounded-lg border p-3 text-xs font-mono ${levelColors[risk.level]}`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="font-bold text-foreground">{risk.category}</span>
              <span className="font-black uppercase text-[10px]">{risk.level}</span>
            </div>
            <p className="text-foreground/70">{risk.explanation}</p>
          </div>
        ))}
      </div>

      {/* Red Flags */}
      {redFlags.length > 0 && (
        <div>
          <h4 className="font-mono text-xs font-bold text-rose-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
            🚨 Red Flags
          </h4>
          <div className="space-y-2">
            {redFlags.map((flag, idx) => (
              <div key={idx} className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 text-xs font-mono">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-rose-400">{flag.flag}</span>
                  <span className={`text-[10px] font-black uppercase ${flag.severity === "HIGH" ? "text-rose-400" : "text-amber-400"}`}>
                    {flag.severity}
                  </span>
                </div>
                <p className="text-foreground/70">{flag.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Key Strengths */}
      {data.strengths && data.strengths.length > 0 && (
        <div>
          <h4 className="font-mono text-xs font-bold text-emerald-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
            ✅ Key Strengths
          </h4>
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
            <ul className="space-y-1.5 text-xs text-foreground/90">
              {data.strengths.map((str, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-emerald-400 mt-0.5">✓</span>
                  <span>{str}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}


function PeersTab({ data }: { data: IPODetailData }) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-4 text-xs font-mono">
        <div className="flex items-start gap-2">
          <Info className="h-4 w-4 text-blue-400 mt-0.5 flex-shrink-0" />
          <div>
            <span className="font-bold text-blue-300 block mb-1">Peer Comparison</span>
            <p className="text-foreground/80 leading-relaxed">
              Peer comparison data requires company-specific analysis with genuinely comparable Indian listed
              Mainboard companies. View the full RHP/DRHP for the company&apos;s own peer comparison table.
            </p>
          </div>
        </div>
      </div>

      {/* Basic comparison with available data */}
      <div className="overflow-x-auto rounded-lg border border-border bg-surface-2/80">
        <table className="w-full text-left text-xs font-mono">
          <thead className="bg-surface-3/80 text-muted-foreground border-b border-border/70">
            <tr>
              <th className="px-3 py-2.5">Metric</th>
              <th className="px-3 py-2.5 text-right">{data.company_name}</th>
              <th className="px-3 py-2.5 text-right">Industry Avg</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40 text-foreground">
            <tr>
              <td className="px-3 py-2.5 text-muted-foreground">P/E Ratio</td>
              <td className="px-3 py-2.5 text-right font-bold">{data.pe_ratio ? `${data.pe_ratio}×` : "N/A"}</td>
              <td className="px-3 py-2.5 text-right">{data.industry_pe ? `${data.industry_pe}×` : "N/A"}</td>
            </tr>
            <tr>
              <td className="px-3 py-2.5 text-muted-foreground">ROE/RONW</td>
              <td className="px-3 py-2.5 text-right font-bold">{data.ronw_pct != null ? `${data.ronw_pct}%` : "N/A"}</td>
              <td className="px-3 py-2.5 text-right text-muted-foreground">—</td>
            </tr>
            <tr>
              <td className="px-3 py-2.5 text-muted-foreground">ROCE</td>
              <td className="px-3 py-2.5 text-right font-bold">{data.roce_pct != null ? `${data.roce_pct}%` : "N/A"}</td>
              <td className="px-3 py-2.5 text-right text-muted-foreground">—</td>
            </tr>
            <tr>
              <td className="px-3 py-2.5 text-muted-foreground">Revenue Growth</td>
              <td className="px-3 py-2.5 text-right font-bold">{data.revenue_growth_pct != null ? `${data.revenue_growth_pct}%` : "N/A"}</td>
              <td className="px-3 py-2.5 text-right text-muted-foreground">—</td>
            </tr>
            <tr>
              <td className="px-3 py-2.5 text-muted-foreground">PAT Margin</td>
              <td className="px-3 py-2.5 text-right font-bold">{data.profit_margin_pct != null ? `${data.profit_margin_pct}%` : "N/A"}</td>
              <td className="px-3 py-2.5 text-right text-muted-foreground">—</td>
            </tr>
            <tr>
              <td className="px-3 py-2.5 text-muted-foreground">Debt/Equity</td>
              <td className="px-3 py-2.5 text-right font-bold">{data.debt_to_equity != null ? `${data.debt_to_equity}×` : "N/A"}</td>
              <td className="px-3 py-2.5 text-right text-muted-foreground">—</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════
// Final Decision Card
// ═══════════════════════════════════════════════════════════════════════

function FinalDecisionCard({ data }: { data: IPODetailData }) {
  const score = data.score;
  const verdict = score.verdict as IPOVerdict;
  const vConfig = VERDICT_CONFIG[verdict] || VERDICT_CONFIG.SUBSCRIBE_WITH_CAUTION;

  // Best suited for
  const listing = score.listing_potential >= 60;
  const longterm = score.longterm_quality >= 60;
  const bestSuited = listing && longterm ? "Both listing-gain and long-term investors"
    : listing ? "Listing-gain investors"
    : longterm ? "Long-term investors"
    : "Neither — consider alternatives";

  return (
    <div className={`rounded-xl border-2 ${vConfig.borderClass} ${vConfig.bgClass} p-5 space-y-4`}>
      <div className="flex items-center justify-between">
        <div>
          <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider block">
            Final Verdict
          </span>
          <span className={`font-mono text-xl font-black ${vConfig.textClass} block mt-1`}>
            {vConfig.emoji} {vConfig.label}
          </span>
        </div>
        <div className="text-right">
          <span className="text-[10px] font-mono text-muted-foreground block">Overall Score</span>
          <span className={`font-mono text-3xl font-black ${vConfig.textClass}`}>
            {score.overall_score}
            <span className="text-sm text-muted-foreground">/100</span>
          </span>
        </div>
      </div>

      {/* Factor Summary Table */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-xs font-mono">
        {score.breakdown.map((item) => {
          const pct = (item.score / item.max) * 100;
          const dotColor = pct >= 70 ? "bg-emerald-400" : pct >= 50 ? "bg-amber-400" : "bg-rose-400";
          const viewColor = pct >= 70 ? "text-emerald-400" : pct >= 50 ? "text-amber-400" : "text-rose-400";
          return (
            <div key={item.category} className="rounded-lg bg-surface-2/30 p-2 text-center">
              <span className="text-[9px] text-muted-foreground block truncate">{item.category}</span>
              <div className="flex items-center justify-center gap-1 mt-1">
                <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                <span className={`font-bold text-[11px] ${viewColor}`}>{item.view}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Line */}
      <div className="border-t border-border/30 pt-3">
        <h5 className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Bottom Line</h5>
        <p className="text-xs text-foreground/90 leading-relaxed">{data.ai_explanation}</p>
      </div>

      {/* Best Suited For */}
      <div className="flex items-center gap-2 text-xs font-mono">
        <span className="text-muted-foreground">Best suited for:</span>
        <span className={`font-bold ${vConfig.textClass}`}>{bestSuited}</span>
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════
// IPO Application Calculator
// ═══════════════════════════════════════════════════════════════════════

function IpoCalculator({ maxPrice, lotSize }: { maxPrice: number; lotSize: number }) {
  const [numLots, setNumLots] = useState(1);
  const [availableCapital, setAvailableCapital] = useState(0);

  if (maxPrice <= 0 || lotSize <= 0) return null;

  const shares = numLots * lotSize;
  const investment = shares * maxPrice;
  const maxAffordableLots = availableCapital > 0 ? Math.floor(availableCapital / (lotSize * maxPrice)) : 0;

  return (
    <div className="rounded-xl border border-border bg-surface-1/90 p-5 backdrop-blur-md">
      <h4 className="font-mono text-xs font-bold text-foreground uppercase tracking-wider mb-4 flex items-center gap-1.5">
        <DollarSign className="h-3.5 w-3.5 text-green-400" />
        IPO Application Calculator
      </h4>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
        <div>
          <label className="text-[10px] text-muted-foreground block mb-1">Number of Lots</label>
          <input
            type="number"
            min={1}
            max={100}
            value={numLots}
            onChange={(e) => setNumLots(Math.max(1, parseInt(e.target.value) || 1))}
            className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-foreground focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="text-[10px] text-muted-foreground block mb-1">Available Capital (₹)</label>
          <input
            type="number"
            min={0}
            value={availableCapital || ""}
            onChange={(e) => setAvailableCapital(Math.max(0, parseInt(e.target.value) || 0))}
            placeholder="Enter amount"
            className="w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="rounded-lg border border-border bg-surface-2/60 p-3">
          <span className="text-[10px] text-muted-foreground block">Total Shares</span>
          <span className="font-bold text-foreground text-lg">{shares.toLocaleString("en-IN")}</span>
        </div>
        <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3">
          <span className="text-[10px] text-blue-400 block">Investment Required</span>
          <span className="font-bold text-blue-400 text-lg">₹{investment.toLocaleString("en-IN")}</span>
        </div>
      </div>

      {availableCapital > 0 && (
        <div className="mt-3 rounded-lg bg-surface-2/40 p-3 flex items-center gap-4 text-xs font-mono">
          <span className="text-muted-foreground">Max affordable lots: <span className="font-bold text-foreground">{maxAffordableLots}</span></span>
          <span className="text-muted-foreground">Capital required: <span className="font-bold text-foreground">₹{(maxAffordableLots * lotSize * maxPrice).toLocaleString("en-IN")}</span></span>
        </div>
      )}
    </div>
  );
}

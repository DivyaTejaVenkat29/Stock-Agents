"use client";

import {
  Activity,
  ArrowRight,
  BarChart3,
  Calendar,
  ChevronRight,
  ExternalLink,
  TrendingUp,
  Users,
} from "lucide-react";
import type { IPOData, IPOVerdict } from "./types";
import { VERDICT_CONFIG } from "./types";

interface IpoCardProps {
  ipo: IPOData;
  onViewDetail: (id: number) => void;
}

export default function IpoCard({ ipo, onViewDetail }: IpoCardProps) {
  const maxP = ipo.issue_price_max || 0;
  const minP = ipo.issue_price_min || 0;
  const lot = ipo.lot_size || 0;
  const minInvestment = maxP * lot;
  const verdict = (ipo.ai_verdict || "SUBSCRIBE_WITH_CAUTION") as IPOVerdict;
  const vConfig = VERDICT_CONFIG[verdict] || VERDICT_CONFIG.SUBSCRIBE_WITH_CAUTION;
  const score = ipo.ai_score ?? 0;

  const openDate = ipo.open_date ? new Date(ipo.open_date) : null;
  const closeDate = ipo.close_date ? new Date(ipo.close_date) : null;

  const formatDate = (d: Date | null) =>
    d ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "TBA";

  const dateRange =
    openDate && closeDate
      ? `${openDate.getDate()} ${openDate.toLocaleString("en-US", { month: "short" })} – ${closeDate.getDate()} ${closeDate.toLocaleString("en-US", { month: "short" })} ${closeDate.getFullYear()}`
      : ipo.listing_date
      ? `Listing: ${ipo.listing_date}`
      : "TBA";

  const statusBadge = () => {
    switch (ipo.status) {
      case "OPEN":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-emerald-400 border border-emerald-500/40">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            OPEN
          </span>
        );
      case "UPCOMING":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-purple-400 border border-purple-500/30">
            UPCOMING
          </span>
        );
      case "LISTED":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-blue-400 border border-blue-500/30">
            LISTED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-mono font-medium text-muted-foreground">
            CLOSED
          </span>
        );
    }
  };

  return (
    <div
      className="group relative flex flex-col rounded-xl border border-border bg-surface-1/95 transition-all hover:border-blue-500/40 hover:shadow-lg hover:shadow-blue-500/5 backdrop-blur-md cursor-pointer"
      onClick={() => onViewDetail(ipo.id)}
    >
      {/* Header */}
      <div className="p-4 pb-3 border-b border-border/60">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-mono text-sm font-bold text-foreground group-hover:text-blue-300 transition-colors truncate">
                {ipo.company_name}
              </h3>
              {ipo.segment === "SME" || ipo.category === "SME" ? (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-mono font-bold text-amber-300 border border-amber-500/40 uppercase">
                  🚀 SME
                </span>
              ) : (
                <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[9px] font-mono font-bold text-blue-300 border border-blue-500/40 uppercase">
                  🏢 MAINBOARD
                </span>
              )}
              {statusBadge()}
              {ipo.screener_url && (
                <a
                  href={ipo.screener_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 rounded bg-blue-500/10 px-1.5 py-0.5 text-[9px] font-mono text-blue-400 hover:text-blue-300 hover:bg-blue-500/20 border border-blue-500/25 transition-all"
                  title="View original on Screener.in"
                >
                  <span>Screener</span>
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
              {ipo.segment === "SME" || ipo.category === "SME" ? "SME PLATFORM" : "MAINBOARD"} · {ipo.sector || "Indian Equities"} · {ipo.listing_at || (ipo.segment === "SME" || ipo.category === "SME" ? "BSE SME / NSE Emerge" : "NSE, BSE")}
            </p>
            {ipo.business_summary && (
              <p className="text-[11px] text-foreground/80 mt-1.5 line-clamp-2 leading-relaxed font-sans">
                {ipo.business_summary}
              </p>
            )}
          </div>

          {/* Score circle */}
          <div className="flex-shrink-0">
            <div
              className={`relative flex h-12 w-12 items-center justify-center rounded-full border-2 ${vConfig.borderClass} ${vConfig.bgClass}`}
            >
              <span className={`font-mono text-sm font-black ${vConfig.textClass}`}>
                {score}
              </span>
              <span className="absolute -bottom-1 text-[8px] font-mono text-muted-foreground">
                /100
              </span>
            </div>
          </div>
        </div>

        {/* Price band and dates */}
        <div className="mt-2.5 flex items-center gap-4 text-xs font-mono flex-wrap">
          {ipo.status === "LISTED" ? (
            <>
              <div>
                <span className="text-[10px] text-muted-foreground block uppercase">IPO Price</span>
                <span className="font-bold text-foreground">
                  {maxP > 0 ? `₹${maxP}` : "N/A"}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground block uppercase">Listing Date</span>
                <span className="font-bold text-foreground">{ipo.listing_date || "Listed"}</span>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground block uppercase">Listing Return</span>
                <span className={`font-bold ${ipo.gmp_percentage >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                  {ipo.gmp_percentage >= 0 ? `+${ipo.gmp_percentage}%` : `${ipo.gmp_percentage}%`}
                </span>
              </div>
            </>
          ) : (
            <>
              <div>
                <span className="text-[10px] text-muted-foreground block uppercase">Price Band</span>
                <span className="font-bold text-foreground">
                  {minP > 0 ? `₹${minP} – ₹${maxP}` : "TBA"}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground block uppercase">Listing / Dates</span>
                <span className="font-bold text-foreground">{dateRange}</span>
              </div>
              {lot > 0 && minInvestment > 0 ? (
                <div className="hidden sm:block">
                  <span className="text-[10px] text-muted-foreground block uppercase">Lot / Min Inv</span>
                  <span className="font-bold text-foreground">
                    {lot} / ₹{minInvestment.toLocaleString("en-IN")}
                  </span>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="p-4 pt-3 space-y-3 flex-1">
        <div className="grid grid-cols-3 gap-2 text-xs">
          {/* Market Cap */}
          <div className="rounded-lg bg-surface-2/60 p-2">
            <span className="text-[10px] font-mono text-muted-foreground block">Market Cap</span>
            <span className="font-mono font-bold text-foreground">
              {ipo.mcap_cr && ipo.mcap_cr > 0
                ? `₹${ipo.mcap_cr.toLocaleString("en-IN")} Cr`
                : ipo.issue_size_cr
                ? `₹${ipo.issue_size_cr.toLocaleString("en-IN")} Cr`
                : "N/A"}
            </span>
          </div>

          {/* ROCE / Subscription */}
          <div className="rounded-lg bg-surface-2/60 p-2">
            <span className="text-[10px] font-mono text-muted-foreground block">
              {ipo.roce_pct != null ? "ROCE" : "Subscription"}
            </span>
            <span className="font-mono font-bold text-foreground">
              {ipo.roce_pct != null ? (
                <span className="text-emerald-400">{ipo.roce_pct}%</span>
              ) : ipo.total_subscription > 0 ? (
                `${ipo.total_subscription}×`
              ) : (
                "N/A"
              )}
            </span>
          </div>

          {/* P/E */}
          <div className="rounded-lg bg-surface-2/60 p-2">
            <span className="text-[10px] font-mono text-muted-foreground block">P/E</span>
            <span className="font-mono font-bold text-foreground">
              {ipo.pe_ratio ? `${ipo.pe_ratio}×` : "N/A"}
              {ipo.industry_pe ? (
                <span className="text-[9px] text-muted-foreground ml-0.5">
                  (Ind: {ipo.industry_pe}×)
                </span>
              ) : null}
            </span>
          </div>

          {/* QIB / Subscription Breakdown */}
          <div className="rounded-lg bg-surface-2/60 p-2">
            <span className="text-[10px] font-mono text-muted-foreground block">QIB</span>
            <span className="font-mono font-bold text-foreground">
              {ipo.qib_subscription > 0 ? `${ipo.qib_subscription}×` : "N/A"}
            </span>
          </div>

          {/* NII */}
          <div className="rounded-lg bg-surface-2/60 p-2">
            <span className="text-[10px] font-mono text-muted-foreground block">NII/HNI</span>
            <span className="font-mono font-bold text-foreground">
              {ipo.nii_subscription > 0 ? `${ipo.nii_subscription}×` : "N/A"}
            </span>
          </div>

          {/* Retail */}
          <div className="rounded-lg bg-surface-2/60 p-2">
            <span className="text-[10px] font-mono text-muted-foreground block">Retail</span>
            <span className="font-mono font-bold text-foreground">
              {ipo.rii_subscription > 0 ? `${ipo.rii_subscription}×` : "N/A"}
            </span>
          </div>
        </div>

        {/* GMP */}
        <div className="flex items-center justify-between rounded-lg bg-surface-2/40 px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <Activity className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-mono text-muted-foreground">GMP</span>
          </div>
          <span className="font-mono font-bold">
            {ipo.gmp_amount > 0 ? (
              <span className="text-emerald-400">
                +₹{ipo.gmp_amount}{" "}
                <span className="text-[10px] text-emerald-400/70">
                  (+{ipo.gmp_percentage}%)
                </span>
              </span>
            ) : ipo.gmp_amount < 0 ? (
              <span className="text-rose-400">
                ₹{ipo.gmp_amount}{" "}
                <span className="text-[10px] text-rose-400/70">
                  ({ipo.gmp_percentage}%)
                </span>
              </span>
            ) : (
              <span className="text-muted-foreground">N/A</span>
            )}
          </span>
        </div>

        {/* AI Verdict */}
        <div
          className={`rounded-lg border ${vConfig.borderClass} ${vConfig.bgClass} p-3`}
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono text-muted-foreground block uppercase tracking-wider">
                AI Verdict
              </span>
              <span className={`font-mono text-sm font-bold ${vConfig.textClass} mt-0.5 block`}>
                {vConfig.emoji} {vConfig.label}
              </span>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-mono text-muted-foreground">Score</div>
              <div className={`font-mono text-lg font-black ${vConfig.textClass}`}>
                {score}<span className="text-xs text-muted-foreground">/100</span>
              </div>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span>
              Listing: {ipo.listing_potential != null ? (
                <span className={ipo.listing_potential >= 60 ? "text-emerald-400" : ipo.listing_potential >= 40 ? "text-amber-400" : "text-rose-400"}>
                  {ipo.listing_potential >= 60 ? "Positive" : ipo.listing_potential >= 40 ? "Neutral" : "Negative"}
                </span>
              ) : "N/A"}
            </span>
            <span>•</span>
            <span>
              Long-Term: {ipo.longterm_quality != null ? (
                <span className={ipo.longterm_quality >= 60 ? "text-emerald-400" : ipo.longterm_quality >= 40 ? "text-amber-400" : "text-rose-400"}>
                  {ipo.longterm_quality >= 60 ? "Positive" : ipo.longterm_quality >= 40 ? "Neutral" : "Negative"}
                </span>
              ) : "N/A"}
            </span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 pb-3 pt-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onViewDetail(ipo.id);
          }}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-blue-600/90 px-3 py-2 text-xs font-mono font-bold text-white hover:bg-blue-500 transition-all"
        >
          <span>View Full Analysis</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

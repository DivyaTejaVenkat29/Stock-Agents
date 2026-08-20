"use client";

import { motion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  Newspaper,
  TrendingDown,
  TrendingUp,
  Minus,
} from "lucide-react";
import { timeAgo } from "@/lib/format";
import type { NewsBundle } from "@/lib/types";

const TREND_META = {
  improving: { icon: ArrowUpRight, text: "improving through the quarter", className: "text-up" },
  worsening: { icon: ArrowDownRight, text: "worsening through the quarter", className: "text-down" },
  stable: { icon: ArrowRight, text: "steady through the quarter", className: "text-secondary" },
} as const;

const SENTIMENT_STYLES = {
  positive: { className: "bg-up/10 text-up border-up/30", icon: TrendingUp, label: "Positive" },
  negative: { className: "bg-down/10 text-down border-down/30", icon: TrendingDown, label: "Negative" },
  neutral: { className: "bg-surface-2 text-secondary border-line", icon: Minus, label: "Neutral" },
} as const;

interface NewsPanelProps {
  news: NewsBundle | null;
  error: string | null;
}

export default function NewsPanel({ news, error }: NewsPanelProps) {
  return (
    <section
      aria-label="Live news"
      className="flex h-full flex-col rounded-lg border border-line bg-surface-1"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="flex items-baseline gap-2 text-sm font-semibold text-foreground">
          <Newspaper className="h-4 w-4 self-center text-secondary" aria-hidden />
          Live News{news ? ` · ${news.symbol}` : ""}
          {news && (
            <span className="text-[11px] font-normal text-muted">
              {news.articleCount} articles · last quarter → today
            </span>
          )}
        </h2>
        {news && (
          <span
            className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${SENTIMENT_STYLES[news.overallSentiment.label].className}`}
          >
            {(() => {
              const Icon = SENTIMENT_STYLES[news.overallSentiment.label].icon;
              return <Icon className="h-3 w-3" aria-hidden />;
            })()}
            {SENTIMENT_STYLES[news.overallSentiment.label].label} ({news.overallSentiment.score > 0 ? "+" : ""}
            {news.overallSentiment.score})
          </span>
        )}
      </div>

      {news?.quarterTimeline && news.quarterTimeline.trend !== "insufficient" && (
        <div className="border-b border-line px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="uppercase tracking-wider text-muted">Quarter sentiment</span>
            {news.quarterTimeline.buckets.map((b) => (
              <span
                key={b.start}
                title={`${b.count} articles ${b.start} → ${b.end}`}
                className={`rounded border px-1.5 py-0.5 font-mono ${
                  b.count === 0
                    ? "border-line text-muted"
                    : b.avgScore > 0.1
                      ? "border-up/30 bg-up/10 text-up"
                      : b.avgScore < -0.1
                        ? "border-down/30 bg-down/10 text-down"
                        : "border-line bg-surface-2 text-secondary"
                }`}
              >
                {b.label} {b.count === 0 ? "—" : `${b.avgScore > 0 ? "+" : ""}${b.avgScore}`}
              </span>
            ))}
            {(() => {
              const t = TREND_META[news.quarterTimeline.trend as keyof typeof TREND_META];
              return (
                <span className={`flex items-center gap-1 ${t.className}`}>
                  <t.icon className="h-3.5 w-3.5" aria-hidden />
                  {t.text}
                </span>
              );
            })()}
          </div>
        </div>
      )}

      <div className="max-h-[560px] flex-1 overflow-y-auto terminal-scroll">
        {error && (
          <p className="p-4 text-xs text-down">News unavailable: {error}</p>
        )}
        {news && news.articles.length === 0 && !error && (
          <p className="p-4 text-xs text-muted">No recent articles found.</p>
        )}
        {news?.articles.map((article, i) => {
          const s = SENTIMENT_STYLES[article.sentiment.label];
          return (
            <motion.a
              key={`${article.link}-${i}`}
              href={article.link ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: Math.min(i * 0.03, 0.4) }}
              className="block border-b border-line px-4 py-3 transition-colors hover:bg-surface-2/60"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm leading-snug text-foreground">{article.title}</p>
                <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                <span
                  className={`flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium ${s.className}`}
                >
                  <s.icon className="h-3 w-3" aria-hidden />
                  {s.label}
                </span>
                {article.source && <span>{article.source}</span>}
                {article.published && <span>{timeAgo(article.published)}</span>}
              </div>
            </motion.a>
          );
        })}
      </div>
    </section>
  );
}

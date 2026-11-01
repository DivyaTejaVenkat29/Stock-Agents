"""Real-Time Global Macro & Benchmark Market Regime Scraper."""

import logging
import feedparser
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Optional
import yfinance as yf

logger = logging.getLogger("trading_agents.macro_scraper")

# Global Macro RSS Feeds
GLOBAL_MACRO_FEEDS = [
    {
        "id": "reuters_world_business",
        "name": "Reuters Global Markets",
        "url": "https://www.reutersagency.com/feed/?best-topics=business-finance&post_type=best",
    },
    {
        "id": "livemint_global",
        "name": "LiveMint Global Markets",
        "url": "https://www.livemint.com/rss/market",
    },
    {
        "id": "economic_times_markets",
        "name": "Economic Times Global",
        "url": "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms",
    },
]

# Domestic Indian Macro, Fiscal Policy & Regulatory RSS Feeds
DOMESTIC_MACRO_FEEDS = [
    {
        "id": "et_economy_policy",
        "name": "Economic Times Policy & Economy",
        "url": "https://economictimes.indiatimes.com/news/economy/policy/rssfeeds/13358319.cms",
    },
    {
        "id": "livemint_policy",
        "name": "LiveMint Domestic Policy",
        "url": "https://www.livemint.com/rss/politics",
    },
    {
        "id": "google_news_india_policy",
        "name": "Google News India Fiscal & Tax Policy",
        "url": "https://news.google.com/rss/search?q=(LTCG+OR+STT+OR+%22Finance+Minister%22+OR+%22Nirmala+Sitharaman%22+OR+%22Union+Budget%22+OR+%22GST+Council%22+OR+%22RBI+MPC%22)+when:3d&hl=en-IN&gl=IN&ceid=IN:en",
    },
]


@dataclass
class GlobalMacroRegime:
    """Represents the real-time global & domestic macroeconomic climate for Indian equity trading."""
    macro_score: float  # Range: -1.0 (Extreme Risk-Off) to +1.0 (Strong Risk-On)
    regime_label: str   # STRONG_BULLISH, MILD_BULLISH, NEUTRAL, MILD_BEARISH, STRONG_BEARISH
    us_market_change_pct: float  # Avg change of S&P500 & Nasdaq
    crude_oil_price: float       # Brent Crude $/bbl
    crude_oil_change_pct: float  # 24h Brent change % (Higher crude is negative for India)
    dxy_change_pct: float        # US Dollar Index 24h change % (Higher USD is negative for FII flows)
    us_10y_yield: float          # US 10-Yr Treasury Yield %
    macro_summary: str           # 2-3 sentence executive synthesis of global & domestic forces
    domestic_policy_score: float = 0.0  # Domestic fiscal/tax/regulatory policy catalyst score
    domestic_policy_summary: str = ""   # Synthesis of domestic government/FM/RBI announcements
    key_global_headlines: list[str] = field(default_factory=list)
    key_domestic_headlines: list[str] = field(default_factory=list)
    updated_at: datetime = field(default_factory=datetime.utcnow)

    def to_dict(self) -> dict[str, Any]:
        return {
            "macro_score": round(self.macro_score, 2),
            "regime_label": self.regime_label,
            "us_market_change_pct": round(self.us_market_change_pct, 2),
            "crude_oil_price": round(self.crude_oil_price, 2),
            "crude_oil_change_pct": round(self.crude_oil_change_pct, 2),
            "dxy_change_pct": round(self.dxy_change_pct, 2),
            "us_10y_yield": round(self.us_10y_yield, 2),
            "domestic_policy_score": round(self.domestic_policy_score, 2),
            "domestic_policy_summary": self.domestic_policy_summary,
            "macro_summary": self.macro_summary,
            "key_global_headlines": self.key_global_headlines[:5],
            "key_domestic_headlines": self.key_domestic_headlines[:5],
            "updated_at": self.updated_at.isoformat(),
        }


class GlobalMacroScraper:
    """Scrapes global macro indicators and RSS feeds to calculate India market beta bias."""

    def __init__(self):
        self._cached_regime: Optional[GlobalMacroRegime] = None
        self._last_fetch_time: Optional[datetime] = None

    def get_global_macro_regime(self, force_refresh: bool = False) -> GlobalMacroRegime:
        """Fetch live global macro benchmarks and compute the composite market regime score."""
        now = datetime.utcnow()
        if not force_refresh and self._cached_regime and self._last_fetch_time:
            # Cache for 15 minutes during intraday sessions
            if (now - self._last_fetch_time).total_seconds() < 900:
                return self._cached_regime

        logger.info("🌐 [Global Macro] Ingesting global benchmarks (US Indices, Crude Oil, DXY, 10Y Yields)...")

        # 1. Fetch Quantitative Global Benchmarks via yfinance
        sp500_pct = 0.0
        nasdaq_pct = 0.0
        crude_price = 80.0
        crude_pct = 0.0
        dxy_pct = 0.0
        us10y_yield = 4.25

        try:
            tickers = yf.Tickers("^GSPC ^IXIC BZ=F DX-Y.NYB ^TNX")
            
            # S&P 500
            try:
                sp_hist = tickers.tickers["^GSPC"].history(period="2d")
                if len(sp_hist) >= 2:
                    sp500_pct = ((sp_hist["Close"].iloc[-1] - sp_hist["Close"].iloc[-2]) / sp_hist["Close"].iloc[-2]) * 100.0
                elif len(sp_hist) == 1:
                    sp500_pct = ((sp_hist["Close"].iloc[-1] - sp_hist["Open"].iloc[-1]) / sp_hist["Open"].iloc[-1]) * 100.0
            except Exception as e:
                logger.debug(f"Failed to fetch S&P500: {e}")

            # Nasdaq
            try:
                nas_hist = tickers.tickers["^IXIC"].history(period="2d")
                if len(nas_hist) >= 2:
                    nasdaq_pct = ((nas_hist["Close"].iloc[-1] - nas_hist["Close"].iloc[-2]) / nas_hist["Close"].iloc[-2]) * 100.0
                elif len(nas_hist) == 1:
                    nasdaq_pct = ((nas_hist["Close"].iloc[-1] - nas_hist["Open"].iloc[-1]) / nas_hist["Open"].iloc[-1]) * 100.0
            except Exception as e:
                logger.debug(f"Failed to fetch Nasdaq: {e}")

            # Brent Crude
            try:
                brent_hist = tickers.tickers["BZ=F"].history(period="2d")
                if len(brent_hist) >= 1:
                    crude_price = float(brent_hist["Close"].iloc[-1])
                if len(brent_hist) >= 2:
                    crude_pct = ((brent_hist["Close"].iloc[-1] - brent_hist["Close"].iloc[-2]) / brent_hist["Close"].iloc[-2]) * 100.0
            except Exception as e:
                logger.debug(f"Failed to fetch Brent Crude: {e}")

            # US Dollar Index (DXY)
            try:
                dxy_hist = tickers.tickers["DX-Y.NYB"].history(period="2d")
                if len(dxy_hist) >= 2:
                    dxy_pct = ((dxy_hist["Close"].iloc[-1] - dxy_hist["Close"].iloc[-2]) / dxy_hist["Close"].iloc[-2]) * 100.0
            except Exception as e:
                logger.debug(f"Failed to fetch DXY: {e}")

            # US 10Y Treasury Yield
            try:
                tnx_hist = tickers.tickers["^TNX"].history(period="1d")
                if len(tnx_hist) >= 1:
                    us10y_yield = float(tnx_hist["Close"].iloc[-1])
            except Exception as e:
                logger.debug(f"Failed to fetch US 10Y Yield: {e}")

        except Exception as e:
            logger.warning(f"Error fetching global macro tickers: {e}")

        # 2. Ingest Global and Domestic Macro News Headlines
        global_headlines = self._fetch_global_macro_headlines()
        domestic_headlines = self._fetch_domestic_macro_headlines()

        # 3. Analyze Domestic Fiscal & Economic Policy Catalysts (FM, Budget, LTCG, STT, RBI)
        domestic_score, domestic_summary = self._analyze_domestic_policy_catalysts(domestic_headlines)

        # 4. Compute Composite Macro Regime Score for Indian Markets
        # US Equity Momentum: +1.0% US Gain -> +0.35 Score
        us_avg_pct = (sp500_pct + nasdaq_pct) / 2.0
        us_score = max(-1.0, min(1.0, us_avg_pct / 1.5)) * 0.40

        # Crude Oil (India is a net oil importer: +2.0% Crude -> -0.30 Score)
        crude_score = -max(-1.0, min(1.0, crude_pct / 2.5)) * 0.30

        # Dollar Index (Stronger USD hurts emerging market FII flows: +1.0% DXY -> -0.20 Score)
        dxy_score = -max(-1.0, min(1.0, dxy_pct / 1.0)) * 0.20

        # 10Y Yields (>4.40% puts pressure on tech & growth equities)
        yield_score = 0.0
        if us10y_yield > 4.50:
            yield_score = -0.10
        elif us10y_yield < 4.00:
            yield_score = +0.10

        external_score = round(us_score + crude_score + dxy_score + yield_score, 2)

        # Blend Domestic Policy Catalyst with Global External Cues
        if abs(domestic_score) > 0.05:
            # Domestic fiscal/regulatory policy carries 50% weight in sovereign Dalal Street sentiment
            composite_score = round(0.50 * external_score + 0.50 * domestic_score, 2)
            # If domestic government catalyst is strongly bullish (e.g., LTCG/STT tax review), ensure regime cannot stay bearish
            if domestic_score >= 0.45 and composite_score < 0.20:
                composite_score = 0.30
        else:
            composite_score = external_score

        composite_score = max(-1.0, min(1.0, composite_score))

        # Regime Categorization
        if composite_score >= 0.40:
            regime_label = "STRONG_BULLISH"
        elif composite_score >= 0.15:
            regime_label = "MILD_BULLISH"
        elif composite_score <= -0.40:
            regime_label = "STRONG_BEARISH"
        elif composite_score <= -0.15:
            regime_label = "MILD_BEARISH"
        else:
            regime_label = "NEUTRAL"

        # Generate Human-Readable Synthesis
        summary_parts = []
        if domestic_summary:
            summary_parts.append(f"🏛️ Domestic Policy: {domestic_summary}")

        if us_avg_pct >= 0.5:
            summary_parts.append(f"US markets closed positive (+{us_avg_pct:.2f}%) providing strong global risk-on tailwinds.")
        elif us_avg_pct <= -0.5:
            summary_parts.append(f"US markets fell ({us_avg_pct:.2f}%) creating global risk-off pressure.")
        else:
            summary_parts.append(f"US markets traded flat ({us_avg_pct:+.2f}%).")

        if crude_pct >= 1.5:
            summary_parts.append(f"Brent Crude spiked +{crude_pct:.1f}% to ${crude_price:.2f}/bbl (macro headwind for India).")
        elif crude_pct <= -1.5:
            summary_parts.append(f"Brent Crude cooled {crude_pct:.1f}% to ${crude_price:.2f}/bbl (margin relief for Indian equities).")
        else:
            summary_parts.append(f"Crude oil stable at ${crude_price:.2f}/bbl.")

        if dxy_pct >= 0.4:
            summary_parts.append(f"US Dollar Index rallied +{dxy_pct:.2f}% raising FII outflow risk.")

        macro_summary = " ".join(summary_parts)

        regime = GlobalMacroRegime(
            macro_score=composite_score,
            regime_label=regime_label,
            us_market_change_pct=us_avg_pct,
            crude_oil_price=crude_price,
            crude_oil_change_pct=crude_pct,
            dxy_change_pct=dxy_pct,
            us_10y_yield=us10y_yield,
            macro_summary=macro_summary,
            domestic_policy_score=domestic_score,
            domestic_policy_summary=domestic_summary,
            key_global_headlines=global_headlines,
            key_domestic_headlines=domestic_headlines,
            updated_at=now,
        )

        self._cached_regime = regime
        self._last_fetch_time = now
        logger.info(f"✅ [Global Macro] Regime: {regime.regime_label} ({regime.macro_score:+.2f}) | {regime.macro_summary}")
        return regime

    def _fetch_global_macro_headlines(self) -> list[str]:
        """Scrape latest global macro headlines from RSS feeds."""
        headlines = []
        for feed_info in GLOBAL_MACRO_FEEDS:
            try:
                parsed = feedparser.parse(feed_info["url"])
                for entry in parsed.entries[:4]:
                    title = getattr(entry, "title", "").strip()
                    if title and title not in headlines:
                        headlines.append(title)
            except Exception as e:
                logger.debug(f"Failed to parse macro feed {feed_info['name']}: {e}")
        return headlines[:8]

    def _fetch_domestic_macro_headlines(self) -> list[str]:
        """Scrape real-time Indian domestic economic, fiscal and tax policy headlines."""
        headlines = []
        for feed_info in DOMESTIC_MACRO_FEEDS:
            try:
                parsed = feedparser.parse(feed_info["url"])
                for entry in parsed.entries[:5]:
                    title = getattr(entry, "title", "").strip()
                    if title and title not in headlines and len(title) > 15:
                        headlines.append(title)
            except Exception as e:
                logger.debug(f"Failed to parse domestic policy feed {feed_info['name']}: {e}")
        return headlines[:10]

    def _analyze_domestic_policy_catalysts(self, headlines: list[str]) -> tuple[float, str]:
        """
        Evaluate domestic Indian policy headlines for systemic macro catalysts (LTCG, STT, Budget, GST, RBI).
        Returns: (domestic_score: float, summary: str)
        """
        import re
        if not headlines:
            return 0.0, ""

        score = 0.0
        reasons = []

        bullish_patterns = [
            (r"(?i)\b(ltcg|stt|securities transaction tax|capital gains?)\b.*\b(hear views|review|revisit|relief|cut|rationali[sz]e|concession|ease|ease burden)\b", 0.70, "FM/Govt review on LTCG/STT taxes sparks broad market risk-on sentiment"),
            (r"(?i)\b(hear views|review|revisit|relief|cut|rationali[sz]e|concession|ease)\b.*\b(ltcg|stt|securities transaction tax|capital gains?)\b", 0.70, "FM/Govt review on LTCG/STT taxes sparks broad market risk-on sentiment"),
            (r"(?i)\b(budget|fm|finance minister|sitharaman|govt)\b.*\b(tax cut|rebate|relief|capex surge|growth stimulus|incentive)\b", 0.50, "Fiscal stimulus/tax relief announced by Finance Ministry"),
            (r"(?i)\b(rbi|mpc|repo rate)\b.*\b(cut|reduction|easing|rate pause|liquidity infusion)\b", 0.45, "Monetary policy easing/liquidity tailwinds from RBI"),
            (r"(?i)\b(gst council|gst rate)\b.*\b(cut|reduction|relief|rationalization)\b", 0.40, "GST tax rationalization boosting corporate profit margins"),
            (r"(?i)\b(pli scheme|manufacturing capex|infrastructure capex)\b.*\b(approval|expansion|boost)\b", 0.35, "Govt capex and PLI expansion driving capital expenditure"),
        ]

        bearish_patterns = [
            (r"(?i)\b(hike|raise|increase|stricter|clampdown|curbs?|ban)\b.*\b(ltcg|stt|f&o|derivatives|capital gains?|margin)\b", -0.65, "Regulatory/tax tightening or F&O curbs impacting market liquidity"),
            (r"(?i)\b(windfall tax|customs duty hike|tariff)\b.*\b(increase|imposed|hiked)\b", -0.40, "Regulatory tax burden or tariff escalation"),
            (r"(?i)\b(rbi|mpc|repo rate)\b.*\b(hike|rate increase|hawkish tightening)\b", -0.45, "Monetary tightening/liquidity drain by RBI"),
        ]

        for text in headlines:
            for pat, delta, explanation in bullish_patterns:
                if re.search(pat, text):
                    score = max(score, delta)
                    if explanation not in reasons:
                        reasons.append(f"{explanation} (Headline: \"{text[:75]}...\")")
                    break

            for pat, delta, explanation in bearish_patterns:
                if re.search(pat, text):
                    score = min(score, delta)
                    if explanation not in reasons:
                        reasons.append(f"{explanation} (Headline: \"{text[:75]}...\")")
                    break

        summary = " | ".join(reasons) if reasons else ""
        return round(score, 2), summary


# Global singleton instance
MACRO_SCRAPER = GlobalMacroScraper()

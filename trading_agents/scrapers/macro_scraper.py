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


@dataclass
class GlobalMacroRegime:
    """Represents the real-time global macroeconomic climate for Indian equity trading."""
    macro_score: float  # Range: -1.0 (Extreme Risk-Off) to +1.0 (Strong Risk-On)
    regime_label: str   # STRONG_BULLISH, MILD_BULLISH, NEUTRAL, MILD_BEARISH, STRONG_BEARISH
    us_market_change_pct: float  # Avg change of S&P500 & Nasdaq
    crude_oil_price: float       # Brent Crude $/bbl
    crude_oil_change_pct: float  # 24h Brent change % (Higher crude is negative for India)
    dxy_change_pct: float        # US Dollar Index 24h change % (Higher USD is negative for FII flows)
    us_10y_yield: float          # US 10-Yr Treasury Yield %
    macro_summary: str           # 2-3 sentence executive synthesis of global forces
    key_global_headlines: list[str] = field(default_factory=list)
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
            "macro_summary": self.macro_summary,
            "key_global_headlines": self.key_global_headlines[:5],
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

        # 2. Ingest Global Macro News Headlines
        global_headlines = self._fetch_global_macro_headlines()

        # 3. Compute Composite Macro Regime Score for Indian Markets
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

        composite_score = round(us_score + crude_score + dxy_score + yield_score, 2)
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
        if us_avg_pct >= 0.5:
            summary_parts.append(f"US markets closed positive (+{us_avg_pct:.2f}%) providing strong global risk-on tailwinds.")
        elif us_avg_pct <= -0.5:
            summary_parts.append(f"US markets fell ({us_avg_pct:.2f}%) creating broad risk-off pre-market pressure.")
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
            key_global_headlines=global_headlines,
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


# Global singleton instance
MACRO_SCRAPER = GlobalMacroScraper()

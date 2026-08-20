"""Real-Time Multi-Source Financial News Scraper (Agent 1 Ingestion Engine)."""

import logging
from datetime import datetime
from typing import Any
import requests
from bs4 import BeautifulSoup
import feedparser
import yfinance as yf

from trading_agents.config import REAL_TIME_NEWS_FEEDS, ACTIVE_INDIAN_TICKERS
from trading_agents.scrapers.ticker_mapper import extract_indian_stock_entities, INDIAN_STOCK_DIRECTORY

logger = logging.getLogger("trading_agents.news_scraper")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
}


class PreMarketNewsScraper:
    """Ingests 100% real-time live financial news from RSS feeds and yfinance corporate streams."""

    def __init__(self, timeout: int = 12):
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update(HEADERS)

    def scrape_all_sources(self) -> list[dict[str, Any]]:
        """Scrape live real-time financial news and extract mentioned Indian stock entities."""
        all_articles: list[dict[str, Any]] = []

        # 1. Fetch live RSS Feeds (Google News NSE, LiveMint, MoneyControl, Economic Times, Business Standard)
        rss_articles = self._fetch_live_rss_feeds()
        all_articles.extend(rss_articles)

        # 2. Fetch live corporate news from Yahoo Finance for active Nifty stocks
        yf_articles = self._fetch_live_yfinance_news()
        all_articles.extend(yf_articles)

        # 3. Match and extract Indian stock tickers
        stock_news_items: list[dict[str, Any]] = []
        seen_headlines = set()

        for article in all_articles:
            headline = article["headline"].strip()
            if not headline or headline in seen_headlines:
                continue
            seen_headlines.add(headline)

            # If article already has an explicit symbol (from yfinance)
            if article.get("symbol"):
                sym = article["symbol"]
                company_name = INDIAN_STOCK_DIRECTORY.get(sym.replace(".NS", ""), {}).get("name", sym)
                sector = INDIAN_STOCK_DIRECTORY.get(sym.replace(".NS", ""), {}).get("sector", "Equities")
                stock_news_items.append({
                    "source": article["source"],
                    "headline": headline,
                    "summary": article.get("summary", ""),
                    "url": article.get("url", ""),
                    "published_at": article.get("published_at", datetime.utcnow()),
                    "symbol": sym,
                    "company_name": company_name,
                    "sector": sector,
                })
            else:
                # Entity extraction from headline and summary text
                combined_text = f"{headline} {article.get('summary', '')}"
                entities = extract_indian_stock_entities(combined_text)

                for entity in entities:
                    stock_news_items.append({
                        "source": article["source"],
                        "headline": headline,
                        "summary": article.get("summary", ""),
                        "url": article.get("url", ""),
                        "published_at": article.get("published_at", datetime.utcnow()),
                        "symbol": entity["symbol"],
                        "company_name": entity["name"],
                        "sector": entity["sector"],
                    })

        logger.info(f"🌐 [Live News] Ingested {len(all_articles)} live financial articles -> mapped {len(stock_news_items)} stock events.")
        return stock_news_items

    def _fetch_live_rss_feeds(self) -> list[dict[str, Any]]:
        """Fetch live real-time RSS articles across major Indian financial portals."""
        articles = []
        for src in REAL_TIME_NEWS_FEEDS:
            try:
                feed = feedparser.parse(src["url"])
                for entry in feed.entries[:30]:
                    headline = getattr(entry, "title", "").strip()
                    summary = getattr(entry, "summary", "") or getattr(entry, "description", "")
                    if summary:
                        summary = BeautifulSoup(summary, "html.parser").get_text().strip()
                    link = getattr(entry, "link", "")

                    if headline and len(headline) > 15:
                        articles.append({
                            "source": src["name"],
                            "headline": headline,
                            "summary": summary[:400] if summary else "",
                            "url": link,
                            "published_at": datetime.utcnow(),
                        })
            except Exception as e:
                logger.warning(f"Live RSS fetch failed for {src['name']}: {e}")

        return articles

    def _fetch_live_yfinance_news(self) -> list[dict[str, Any]]:
        """Fetch real-time live company corporate news from Yahoo Finance for active Nifty 50 stocks."""
        articles = []
        # Query top active bluechips in parallel
        for symbol in ACTIVE_INDIAN_TICKERS[:12]:
            try:
                ticker = yf.Ticker(symbol)
                news_items = getattr(ticker, "news", []) or []
                for item in news_items[:4]:
                    content = item.get("content", {})
                    title = content.get("title") or item.get("title") or item.get("headline")
                    summary = content.get("summary") or item.get("summary") or ""
                    url = content.get("canonicalUrl", {}).get("url") if isinstance(content.get("canonicalUrl"), dict) else item.get("link", "")

                    if title:
                        articles.append({
                            "source": f"Yahoo Finance ({symbol})",
                            "headline": title.strip(),
                            "summary": summary.strip()[:400] if summary else "",
                            "url": str(url) if url else "",
                            "published_at": datetime.utcnow(),
                            "symbol": symbol,
                        })
            except Exception as e:
                logger.debug(f"yfinance news stream check failed for {symbol}: {e}")

        return articles

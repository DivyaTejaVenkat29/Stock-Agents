"""Real-Time Multi-Source Live IPO Web Scraper (Agent 5 Ingestion Engine)."""

import logging
import re
from datetime import datetime
from typing import Any, Optional
import requests
from bs4 import BeautifulSoup
import feedparser

logger = logging.getLogger("trading_agents.ipo_scraper")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
}

IPO_RSS_FEEDS = [
    {
        "name": "Google News India IPO Tracker",
        "url": "https://news.google.com/rss/search?q=IPO+India+NSE+BSE+GMP+subscription+allotment&hl=en-IN&gl=IN&ceid=IN:en",
    },
    {
        "name": "MoneyControl IPO & Markets",
        "url": "https://www.moneycontrol.com/rss/business.xml",
    },
    {
        "name": "Economic Times Markets IPO Feed",
        "url": "https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms",
    },
    {
        "name": "LiveMint IPO & Markets Feed",
        "url": "https://www.livemint.com/rss/markets",
    },
]


class LiveIPOScraper:
    """Dynamically ingests 100% live Indian mainboard and SME IPO news, stats & Chittorgarh data."""

    def __init__(self, timeout: int = 12):
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update(HEADERS)

    def scrape_chittorgarh_live_ipos(self, max_records: int = 25) -> list[dict[str, Any]]:
        """Fetch Chittorgarh live IPO dashboard and parse 100% real dates, prices, lot sizes, financials & KPIs."""
        try:
            from backend.services.chittorgarh_ipo import get_all_chittorgarh_ipos
            return get_all_chittorgarh_ipos(limit=max_records, mainboard_only=False)
        except ImportError:
            try:
                from services.chittorgarh_ipo import get_all_chittorgarh_ipos
                return get_all_chittorgarh_ipos(limit=max_records, mainboard_only=False)
            except Exception as e:
                logger.warning(f"Could not import chittorgarh_ipo service: {e}")
                return []
        except Exception as e:
            logger.warning(f"Live Chittorgarh scraper error: {e}")
            return []

    def _parse_chittorgarh_dates(self, date_range_str: str, listing_date_raw: str) -> tuple[Optional[str], Optional[str], Optional[str]]:
        open_date, close_date, listing_date = None, None, None
        try:
            if listing_date_raw:
                m = re.search(r'(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),?\s+(\d{4})', listing_date_raw)
                if m:
                    dt = datetime.strptime(f"{m.group(2)} {m.group(1)} {m.group(3)}", "%d %b %Y")
                    listing_date = dt.strftime("%Y-%m-%d")

            if date_range_str:
                m1 = re.search(r'(\d{1,2})\s+to\s+(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec),?\s+(\d{4})', date_range_str)
                if m1:
                    o_day, c_day, month, year = m1.group(1), m1.group(2), m1.group(3), m1.group(4)
                    o_dt = datetime.strptime(f"{o_day} {month} {year}", "%d %b %Y")
                    c_dt = datetime.strptime(f"{c_day} {month} {year}", "%d %b %Y")
                    open_date = o_dt.strftime("%Y-%m-%d")
                    close_date = c_dt.strftime("%Y-%m-%d")
                else:
                    m2 = re.search(r'(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+to\s+(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec),?\s+(\d{4})', date_range_str)
                    if m2:
                        o_day, o_month, c_day, c_month, year = m2.group(1), m2.group(2), m2.group(3), m2.group(4), m2.group(5)
                        o_dt = datetime.strptime(f"{o_day} {o_month} {year}", "%d %b %Y")
                        c_dt = datetime.strptime(f"{c_day} {c_month} {year}", "%d %b %Y")
                        open_date = o_dt.strftime("%Y-%m-%d")
                        close_date = c_dt.strftime("%Y-%m-%d")
        except Exception as e:
            logger.warning(f"Error parsing date strings '{date_range_str}' / '{listing_date_raw}': {e}")

        return open_date, close_date, listing_date

    def scrape_live_ipo_news(self) -> list[dict[str, Any]]:
        """Fetch live RSS feeds and extract IPO news events."""
        scraped_events: list[dict[str, Any]] = []
        seen_headlines: set[str] = set()

        for src in IPO_RSS_FEEDS:
            try:
                feed = feedparser.parse(src["url"])
                for entry in feed.entries[:25]:
                    title = getattr(entry, "title", "").strip()
                    summary = getattr(entry, "summary", "") or getattr(entry, "description", "")
                    if summary:
                        summary = BeautifulSoup(summary, "html.parser").get_text().strip()
                    link = getattr(entry, "link", "")

                    if title and ("ipo" in title.lower() or "gmp" in title.lower()):
                        if title in seen_headlines:
                            continue
                        seen_headlines.add(title)

                        # Extract metadata & market cap segment
                        extracted = self._parse_ipo_headline_metadata(title, summary)
                        scraped_events.append({
                            "source": src["name"],
                            "headline": title,
                            "summary": summary[:400] if summary else "",
                            "url": link,
                            "published_at": datetime.utcnow(),
                            **extracted,
                        })
            except Exception as e:
                logger.warning(f"Live IPO RSS fetch failed for {src['name']}: {e}")

        logger.info(f"🌐 [Live IPO Scraper] Extracted {len(scraped_events)} live IPO news signals.")
        return scraped_events

    def _parse_ipo_headline_metadata(self, title: str, summary: str) -> dict[str, Any]:
        """Parse market cap category, GMP estimates, and status from headline text."""
        combined = f"{title} {summary}".lower()

        # Categorize Market Cap
        if "sme" in combined or "sme ipo" in combined:
            category = "SME"
        elif any(k in combined for k in ["jio", "hyundai", "swiggy", "bajaj housing", "ntpc green", "tatacapital"]):
            category = "LARGE_CAP"
        elif any(k in combined for k in ["premier energies", "waaree", "hexaware", "firstcry", "ather", "ola electric"]):
            category = "MID_CAP"
        else:
            category = "SMALL_CAP"

        # Categorize Status
        if "subscribed" in combined or "open" in combined or "day 1" in combined or "day 2" in combined or "day 3" in combined:
            status = "OPEN"
        elif "listing" in combined or "lists at" in combined or "debut" in combined:
            status = "LISTED"
        elif "closed" in combined or "allotment" in combined:
            status = "CLOSED"
        else:
            status = "UPCOMING"

        # Try regex extract GMP %
        gmp_pct = 0.0
        gmp_match = re.search(r"gmp\s*(?:of|at|\+)?\s*₹?\s*(\d+)", combined)
        gmp_pct_match = re.search(r"gmp\s*(?:of|at|\+)?\s*(\d+(?:\.\d+)?)\s*%", combined)
        if gmp_pct_match:
            gmp_pct = float(gmp_pct_match.group(1))
        elif gmp_match:
            gmp_pct = float(gmp_match.group(1)) * 0.5  # estimate %

        return {
            "category": category,
            "status": status,
            "gmp_percentage": gmp_pct,
        }

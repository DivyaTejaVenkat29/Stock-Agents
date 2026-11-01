"""Real-Time Multi-Source Financial News Scraper (Agent 1 Ingestion Engine)."""

import io
import logging
import re
import urllib.parse
from datetime import datetime
from typing import Any, Optional
import requests
from bs4 import BeautifulSoup
import feedparser
import yfinance as yf

try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None

try:
    import pypdfium2 as pdfium
except ImportError:
    pdfium = None

try:
    from curl_cffi import requests as cffi_requests
except ImportError:
    cffi_requests = None

try:
    import googlenewsdecoder
except ImportError:
    googlenewsdecoder = None

from trading_agents.config import REAL_TIME_NEWS_FEEDS, ACTIVE_INDIAN_TICKERS
from trading_agents.scrapers.ticker_mapper import extract_indian_stock_entities, INDIAN_STOCK_DIRECTORY
from trading_agents.scrapers.embedding_extractor import SEMANTIC_EXTRACTOR

logger = logging.getLogger("trading_agents.news_scraper")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


def is_recent_news(pub_dt: Optional[datetime], max_hours: float = 18.0) -> bool:
    """Ensure article was published within max_hours of current session (strictly today's trading catalyst)."""
    if not pub_dt:
        return True
    try:
        now_utc = datetime.utcnow()
        if hasattr(pub_dt, "tzinfo") and pub_dt.tzinfo:
            from datetime import timezone
            pub_dt = pub_dt.astimezone(timezone.utc).replace(tzinfo=None)
        age = (now_utc - pub_dt).total_seconds() / 3600.0
        return age <= max_hours
    except Exception:
        return True


def contains_stale_date(text: str, url: str = "") -> bool:
    """Detect if article headline, summary or URL references a past date (e.g. Sept 21 when today is Sept 23)."""
    combined = f"{text} {url}".lower()
    from datetime import timedelta
    today_dt = datetime.now()
    today_day = today_dt.day

    for delta in range(1, 10):
        past_dt = today_dt - timedelta(days=delta)
        p_day = past_dt.day
        p_month_abbr = past_dt.strftime("%b").lower()
        p_month_full = past_dt.strftime("%B").lower()

        patterns = [
            f"{p_month_abbr} {p_day}",
            f"{p_month_abbr} {p_day:02d}",
            f"{p_month_full} {p_day}",
            f"{p_month_full} {p_day:02d}",
            f"{p_day} {p_month_abbr}",
            f"{p_day:02d} {p_month_abbr}",
            f"{p_day}-{p_month_abbr}",
            f"{p_day:02d}-{p_month_abbr}",
        ]
        for pat in patterns:
            if re.search(r'(?:\b|_|-)' + re.escape(pat) + r'(?:\b|_|-|\.|\s)', combined):
                # Ensure today's date is not also present
                today_patterns = [
                    f"{today_dt.strftime('%b').lower()} {today_day}",
                    f"{today_dt.strftime('%B').lower()} {today_day}",
                ]
                if not any(t_pat in combined for t_pat in today_patterns):
                    return True
    return False


class PreMarketNewsScraper:
    """Ingests 100% real-time premier pre-market research and live financial news."""

    def __init__(self, timeout: int = 15):
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update(HEADERS)

    # Regex patterns for pure retrospective price recaps and stale return summaries
    NOISE_PATTERNS = [
        r"(?i)\b(check\s*1-week|check\s*returns?|1-year\s*returns?|5-year\s*returns?|3-year\s*returns?)\b",
        r"(?i)\b(target\s*price\s*history|52-week\s*high\s*low\s*table|historical\s*chart\s*pattern)\b",
    ]

    def is_retrospective_noise(self, text: str) -> bool:
        """Identify if an article is backward-looking price recap rather than a fresh market catalyst."""
        for pat in self.NOISE_PATTERNS:
            if re.search(pat, text):
                return True
        return False

    def scrape_all_sources(self) -> list[dict[str, Any]]:
        """Scrape live real-time financial news across premier Indian sources (ICICI Direct, CNBC-TV18, NDTV Profit, etc.)."""
        all_articles: list[dict[str, Any]] = []

        # 1. Primary: ICICI Direct Daily Opening Bell PDF
        icici_pdf_articles = self._fetch_icici_opening_bell_pdf()
        all_articles.extend(icici_pdf_articles)

        # 2. Primary: CNBC-TV18 Daily 'Stocks to Watch for Today'
        cnbc_daily_articles = self._fetch_cnbc_daily_stocks_to_watch()
        all_articles.extend(cnbc_daily_articles)

        # 3. Primary: NDTV Profit Daily 'Stock Market Today: All You Need To Know Going Into Trade'
        ndtv_daily_articles = self._fetch_ndtv_profit_all_you_need_to_know()
        all_articles.extend(ndtv_daily_articles)

        # 4. Supplementary: Direct live articles from CNBC-TV18 Market & Stocks web pages
        cnbc_direct = self._fetch_cnbc_tv18_direct()
        all_articles.extend(cnbc_direct)

        # 5. Live RSS Feeds across major Indian financial portals
        rss_articles = self._fetch_live_rss_feeds()
        all_articles.extend(rss_articles)

        # 6. Live corporate news from Yahoo Finance for active Nifty stocks
        yf_articles = self._fetch_live_yfinance_news()
        all_articles.extend(yf_articles)

        # 3. Match and extract Indian stock tickers with noise filtering
        stock_news_items: list[dict[str, Any]] = []
        seen_headlines = set()

        for article in all_articles:
            headline = article["headline"].strip()
            if not headline or headline in seen_headlines:
                continue
            seen_headlines.add(headline)

            # Filter out retrospective noise and generic daily recap blogs
            if self.is_retrospective_noise(headline):
                logger.debug(f"[News Scraper Filter] Dropped retrospective noise: '{headline}'")
                continue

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

        logger.info(f"🌐 [Live News] Ingested {len(all_articles)} live financial articles -> mapped {len(stock_news_items)} high-quality stock catalyst events.")
        return stock_news_items

    def _fetch_live_rss_feeds(self) -> list[dict[str, Any]]:
        """Fetch live real-time RSS articles across major Indian financial portals (strictly today's catalysts)."""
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

                    if not headline or len(headline) < 15:
                        continue

                    # Extract real publication datetime from feed entry
                    pub_dt = datetime.utcnow()
                    if hasattr(entry, "published_parsed") and entry.published_parsed:
                        try:
                            pub_dt = datetime(*entry.published_parsed[:6])
                        except Exception:
                            pass
                    elif hasattr(entry, "updated_parsed") and entry.updated_parsed:
                        try:
                            pub_dt = datetime(*entry.updated_parsed[:6])
                        except Exception:
                            pass

                    # Drop stale news from previous days (older than 18 hours or mentioning past dates)
                    if not is_recent_news(pub_dt, max_hours=18.0) or contains_stale_date(headline, link):
                        logger.debug(f"[Date Filter] Dropped stale RSS article ({pub_dt}): '{headline}'")
                        continue

                    articles.append({
                        "source": src["name"],
                        "headline": headline,
                        "summary": summary[:400] if summary else "",
                        "url": link,
                        "published_at": pub_dt,
                    })
            except Exception as e:
                logger.warning(f"Live RSS fetch failed for {src['name']}: {e}")

        return articles

    def _fetch_live_yfinance_news(self) -> list[dict[str, Any]]:
        """Fetch real-time live company corporate news from Yahoo Finance for active Nifty 50 stocks (strictly today)."""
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
                    pub_time = item.get("providerPublishTime")
                    pub_dt = datetime.utcfromtimestamp(pub_time) if pub_time else datetime.utcnow()

                    if title:
                        t_str = title.strip()
                        url_str = str(url) if url else ""
                        if not is_recent_news(pub_dt, max_hours=18.0) or contains_stale_date(t_str, url_str):
                            logger.debug(f"[Date Filter] Dropped stale yfinance article ({pub_dt}): '{t_str}'")
                            continue

                        articles.append({
                            "source": f"Yahoo Finance ({symbol})",
                            "headline": t_str,
                            "summary": summary.strip()[:400] if summary else "",
                            "url": url_str,
                            "published_at": pub_dt,
                            "symbol": symbol,
                        })
            except Exception as e:
                logger.debug(f"yfinance news stream check failed for {symbol}: {e}")

        return articles

    def _fetch_cnbc_tv18_direct(self) -> list[dict[str, Any]]:
        """Scrape live articles directly from CNBC-TV18 Market and Stocks pages."""
        articles = []
        urls = [
            "https://www.cnbctv18.com/market/stocks/",
            "https://www.cnbctv18.com/market/",
        ]
        for url in urls:
            try:
                r = self.session.get(url, timeout=self.timeout)
                if r.status_code == 200:
                    soup = BeautifulSoup(r.text, "html.parser")
                    # Extract headlines from headings and links
                    for elem in soup.find_all(["h2", "h3", "h4"]):
                        txt = elem.get_text().strip()
                        if len(txt) > 25:
                            parent_a = elem.find_parent("a") or elem.find("a")
                            link = parent_a.get("href", "") if parent_a else ""
                            if link and not link.startswith("http"):
                                link = f"https://www.cnbctv18.com{link}"
                            articles.append({
                                "source": "CNBC-TV18 Live Market",
                                "headline": txt,
                                "summary": "",
                                "url": link or url,
                                "published_at": datetime.utcnow(),
                            })
            except Exception as e:
                logger.warning(f"CNBC-TV18 direct scrape failed for {url}: {e}")

        return articles

    def _fetch_icici_opening_bell_pdf(self) -> list[dict[str, Any]]:
        """Download and extract high-conviction research insights across all pages of ICICI Direct Opening Bell PDF."""
        if not PdfReader:
            logger.warning("pypdf is not installed; skipping ICICI Direct PDF parsing.")
            return []

        articles = []
        pdf_url = "https://www.icicidirect.com/mailcontent/openingbell.pdf"
        try:
            r = self.session.get(pdf_url, timeout=self.timeout)
            if r.status_code == 200 and r.content:
                reader = PdfReader(io.BytesIO(r.content))
                total_pages = len(reader.pages)
                logger.info(f"📄 [ICICI Direct] Successfully downloaded openingbell.pdf ({total_pages} pages)")

                header_footer_regex = re.compile(
                    r"(?:ICICI\s+Securities\s*\|\s*Retail\s+Research|"
                    r"ICICI\s+Direct\s+Research|"
                    r"Opening\s+Bell|"
                    r"^\s*\d+\s*$)",
                    re.IGNORECASE | re.MULTILINE
                )

                candidate_blocks: list[dict[str, Any]] = []

                for page_idx, page in enumerate(reader.pages):
                    page_num = page_idx + 1
                    try:
                        raw_text = page.extract_text(extraction_mode="layout") or ""
                    except Exception:
                        raw_text = page.extract_text() or ""
                    if not raw_text.strip():
                        continue

                    # Skip pure legal disclaimer / certification page (usually final page)
                    if "ANALYST CERTIFICATION" in raw_text and "I/We, Pankaj Pandey" in raw_text:
                        continue

                    # Clean running header/footer per page
                    cleaned_page = header_footer_regex.sub("", raw_text).strip()

                    # Split on bullet points (•, \u2022, \uf0b7, ?, -), numbered items, or paragraph breaks
                    raw_blocks = re.split(r"(?:\n\s*[•\u2022\uf0b7\?]\s*|\n\s*\d+\.\s+|\n\s*\n\s*\n)", cleaned_page)

                    for b in raw_blocks:
                        p = re.sub(r"\s+", " ", b).strip().lstrip("•?*-").strip()
                        if len(p) < 35 or len(p) > 3000:
                            continue

                        # Pre-filter tabular noise and generic headers
                        if any(ign in p for ign in ["Key Economic Indicator", "RBI Repo Rate", "CY24 CY25 YTD", "NSE Derivative Turnover", "Exchange Cash Turnover"]):
                            continue

                        candidate_blocks.append({
                            "page": page_num,
                            "text": p
                        })

                # Rank all candidate sections across all pages using semantic embeddings
                ranked_sections = SEMANTIC_EXTRACTOR.rank_pdf_sections(candidate_blocks, top_k=40)

                for item in ranked_sections:
                    p = item["text"]
                    page_num = item.get("page", 1)

                    # Extract concise headline
                    first_sentence = p.split(". ")[0].strip()
                    if 20 < len(first_sentence) < 130:
                        headline = first_sentence
                    else:
                        headline = p[:110]

                    articles.append({
                        "source": f"ICICI Direct Opening Bell PDF (Page {page_num})",
                        "headline": headline,
                        "summary": p,
                        "url": pdf_url,
                        "published_at": datetime.utcnow(),
                    })

                logger.info(f"📄 [ICICI Direct] Successfully embedded & ranked {len(articles)} catalysts from {total_pages} PDF pages.")
        except Exception as e:
            logger.warning(f"ICICI Direct Opening Bell PDF fetch failed: {e}")

        return articles

    def _fetch_cnbc_daily_stocks_to_watch(self) -> list[dict[str, Any]]:
        """Scrape today's CNBC-TV18 'Stocks to Watch' article directly from tags/stocks-to-watch.htm matching current date."""
        articles = []
        try:
            today_dt = datetime.now()
            month_full = today_dt.strftime("%B").lower()  # e.g. september
            day_num = today_dt.strftime("%d").lstrip("0")  # e.g. 23

            tag_url = "https://www.cnbctv18.com/tags/stocks-to-watch.htm"
            r = self.session.get(tag_url, timeout=self.timeout)
            target_url = None

            if r.status_code == 200:
                # Find all stocks-to-watch article URLs in tag page
                all_urls = set()
                matches = re.findall(r'https://www\.cnbctv18\.com/[^\s"\'\\]*stocks-to-watch[^\s"\'\\]*', r.text)
                for m in matches:
                    clean = m.rstrip("\\/.,;:")
                    if clean.endswith(".htm") and "tags/stocks-to-watch.htm" not in clean:
                        all_urls.add(clean)

                # Search and match current day's edition strictly
                for u in sorted(all_urls, reverse=True):
                    u_lower = u.lower()
                    if f"for-{month_full}-{day_num}-" in u_lower or f"{month_full}-{day_num}-" in u_lower or f"-{month_full}-{day_num}." in u_lower:
                        target_url = u
                        break

            # Fallback to search index if tag page didn't contain today's link yet
            if not target_url:
                q = f'site:cnbctv18.com/photos/market/ OR site:cnbctv18.com/market/ "stocks to watch" {month_full} {day_num}'
                feed_url = f"https://news.google.com/rss/search?q={urllib.parse.quote(q)}&hl=en-IN&gl=IN&ceid=IN:en"
                feed = feedparser.parse(feed_url)
                for top_entry in feed.entries[:5]:
                    pub_tuple = getattr(top_entry, "published_parsed", None)
                    entry_pub_dt = datetime(*pub_tuple[:6]) if pub_tuple else None
                    if not is_recent_news(entry_pub_dt, max_hours=18.0) or contains_stale_date(top_entry.title):
                        continue

                    if googlenewsdecoder:
                        try:
                            decoded = googlenewsdecoder.new_decoderv1(top_entry.link)
                            target_url = decoded.get("decoded_url")
                        except Exception:
                            target_url = top_entry.link
                    else:
                        target_url = top_entry.link
                    break

            if target_url and not contains_stale_date(target_url):
                req_lib = cffi_requests if cffi_requests else self.session
                r_art = req_lib.get(target_url, timeout=self.timeout) if not cffi_requests else req_lib.get(target_url, impersonate="chrome124", timeout=self.timeout)
                if r_art.status_code == 200:
                    soup = BeautifulSoup(r_art.text, "html.parser")
                    blocks = [p.get_text().strip() for p in soup.find_all(["p", "h2", "h3", "li"]) if len(p.get_text().strip()) > 30]
                    for block in blocks:
                        if contains_stale_date(block):
                            continue
                        articles.append({
                            "source": "CNBC-TV18 Stocks to Watch (Daily)",
                            "headline": block[:140],
                            "summary": block,
                            "url": target_url,
                            "published_at": datetime.utcnow(),
                        })
                    logger.info(f"📺 [CNBC-TV18 Tag Scraper] Successfully extracted {len(articles)} points for {month_full} {day_num} from: {target_url}")
        except Exception as e:
            logger.warning(f"CNBC-TV18 daily stocks to watch extraction failed: {e}")

        return articles

    def _fetch_ndtv_profit_all_you_need_to_know(self) -> list[dict[str, Any]]:
        """Dynamically search and scrape today's NDTV Profit 'Stock Market Today: All You Need To Know' article."""
        articles = []
        try:
            today_dt = datetime.now()
            month_abbr = today_dt.strftime("%b")  # e.g. Sept
            day_num = today_dt.strftime("%d").lstrip("0")  # e.g. 23

            q = f'site:ndtvprofit.com/markets/ "all you need to know" OR "going into trade" {month_abbr} {day_num}'
            feed_url = f"https://news.google.com/rss/search?q={urllib.parse.quote(q)}&hl=en-IN&gl=IN&ceid=IN:en"
            feed = feedparser.parse(feed_url)

            target_url = None
            for top_entry in feed.entries[:5]:
                pub_tuple = getattr(top_entry, "published_parsed", None)
                entry_pub_dt = datetime(*pub_tuple[:6]) if pub_tuple else None
                # Must be published within the last 18 hours (today) and must NOT be from previous days
                if not is_recent_news(entry_pub_dt, max_hours=18.0) or contains_stale_date(top_entry.title):
                    continue

                if googlenewsdecoder:
                    try:
                        decoded = googlenewsdecoder.new_decoderv1(top_entry.link)
                        target_url = decoded.get("decoded_url")
                    except Exception:
                        target_url = top_entry.link
                else:
                    target_url = top_entry.link
                break

            if target_url and not contains_stale_date(target_url):
                req_lib = cffi_requests if cffi_requests else self.session
                r = req_lib.get(target_url, timeout=self.timeout) if not cffi_requests else req_lib.get(target_url, impersonate="chrome124", timeout=self.timeout)
                if r.status_code == 200:
                    soup = BeautifulSoup(r.text, "html.parser")
                    blocks = [p.get_text().strip() for p in soup.find_all(["p", "h2", "h3", "li"]) if len(p.get_text().strip()) > 30]
                    for block in blocks:
                        if contains_stale_date(block):
                            continue
                        articles.append({
                            "source": "NDTV Profit All You Need To Know (Daily)",
                            "headline": block[:140],
                            "summary": block,
                            "url": target_url,
                            "published_at": datetime.utcnow(),
                        })
                    logger.info(f"📊 [NDTV Profit Daily] Scraped {len(articles)} market catalyst points from: {target_url}")
        except Exception as e:
            logger.warning(f"NDTV Profit daily extraction failed: {e}")

        return articles



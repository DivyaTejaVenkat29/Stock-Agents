"""Live financial news retrieval with sentiment scoring.

Mirrors the retrieval structure of https://github.com/DivyaTejaVenkat29/news_app:
Google News RSS search built from topic terms, parsed with feedparser, each
entry reduced to title/summary/link/published/image_url and filtered to the
last N days. On top of that we compute a lexicon-based sentiment score per
article and aggregate it into a ticker-level sentiment.
"""

from __future__ import annotations

import re
import warnings
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from typing import Any, Optional
from urllib.parse import quote_plus

import feedparser

warnings.simplefilter("ignore", FutureWarning)

GOOGLE_NEWS_RSS = "https://news.google.com/rss/search?q={query}&hl=en-US&gl=US&ceid=US:en"

POSITIVE_WORDS = {
    "beat", "beats", "surge", "surges", "soar", "soars", "rally", "rallies", "record",
    "growth", "grows", "gain", "gains", "profit", "profits", "upgrade", "upgraded",
    "outperform", "strong", "bullish", "buy", "rises", "rise", "jump", "jumps",
    "boost", "boosts", "high", "expansion", "exceeds", "tops", "positive", "up",
    "win", "wins", "breakthrough", "dividend", "buyback", "raised", "raises",
}

NEGATIVE_WORDS = {
    "miss", "misses", "fall", "falls", "drop", "drops", "plunge", "plunges", "slump",
    "slumps", "loss", "losses", "downgrade", "downgraded", "underperform", "weak",
    "bearish", "sell", "declines", "decline", "cut", "cuts", "layoff", "layoffs",
    "lawsuit", "probe", "investigation", "fraud", "recall", "warning", "warns",
    "down", "low", "crash", "tumble", "tumbles", "negative", "risk", "fears", "fear",
}


def score_sentiment(text: str) -> dict[str, Any]:
    """Simple lexicon sentiment: score in [-1, 1] plus a label."""
    words = re.findall(r"[a-z']+", text.lower())
    pos = sum(1 for w in words if w in POSITIVE_WORDS)
    neg = sum(1 for w in words if w in NEGATIVE_WORDS)
    total = pos + neg
    score = 0.0 if total == 0 else (pos - neg) / total
    if score > 0.15:
        label = "positive"
    elif score < -0.15:
        label = "negative"
    else:
        label = "neutral"
    return {"score": round(score, 3), "label": label, "positiveHits": pos, "negativeHits": neg}


def _entry_image(entry: Any) -> Optional[str]:
    """image_url extraction priority: media_content -> enclosures -> image links."""
    media = getattr(entry, "media_content", None)
    if media:
        url = media[0].get("url")
        if url:
            return url
    for enc in getattr(entry, "enclosures", []) or []:
        if str(enc.get("type", "")).startswith("image/") and enc.get("href"):
            return enc["href"]
    for link in getattr(entry, "links", []) or []:
        if str(link.get("type", "")).startswith("image/") and link.get("href"):
            return link["href"]
    return None


def _entry_published(entry: Any) -> Optional[datetime]:
    parsed = getattr(entry, "published_parsed", None) or getattr(entry, "updated_parsed", None)
    if parsed:
        try:
            return datetime(*parsed[:6])
        except (TypeError, ValueError):
            return None
    return None


def _strip_html(text: str) -> str:
    return re.sub(r"<[^>]+>", "", text or "").strip()


def _parse_articles(url: str, cutoff: Optional[datetime] = None) -> list[dict[str, Any]]:
    """Parse a Google News RSS url into scored article dicts, newest first."""
    feed = feedparser.parse(url)
    articles = []
    for entry in feed.entries:
        published = _entry_published(entry)
        if cutoff is not None and published is not None and published < cutoff:
            continue
        title = _strip_html(getattr(entry, "title", ""))
        summary = _strip_html(getattr(entry, "summary", ""))
        if not title:
            continue
        source = None
        src = getattr(entry, "source", None)
        if src is not None:
            source = getattr(src, "title", None)
        articles.append(
            {
                "title": title,
                "summary": summary[:400],
                "link": getattr(entry, "link", None),
                "published": published.isoformat() if published else None,
                "imageUrl": _entry_image(entry),
                "source": source,
                "sentiment": score_sentiment(f"{title} {summary}"),
            }
        )

    articles.sort(key=lambda a: a["published"] or "", reverse=True)
    return articles


def fetch_stock_news(topics: list[str], days: int = 7, limit: int = 150) -> list[dict[str, Any]]:
    """Fetch news from Google News RSS for the given topics, last `days` days."""
    url = GOOGLE_NEWS_RSS.format(query=quote_plus(" ".join(topics)))
    return _parse_articles(url, cutoff=datetime.now() - timedelta(days=days))[:limit]


def fetch_news_window(topics: list[str], start: datetime, end: datetime, limit: int = 150) -> list[dict[str, Any]]:
    """Fetch news for a specific date window via Google News after:/before: operators."""
    query = f"{' '.join(topics)} after:{start:%Y-%m-%d} before:{end:%Y-%m-%d}"
    url = GOOGLE_NEWS_RSS.format(query=quote_plus(query))
    return _parse_articles(url)[:limit]


def _month_windows(now: datetime) -> list[tuple[datetime, datetime]]:
    """Three ~monthly windows covering the last quarter up to today."""
    return [
        (now - timedelta(days=90), now - timedelta(days=60)),
        (now - timedelta(days=60), now - timedelta(days=30)),
        (now - timedelta(days=30), now + timedelta(days=1)),
    ]


def _timeline_from_windows(
    windows: list[tuple[datetime, datetime]],
    results: list[list[dict[str, Any]]],
    now: datetime,
) -> dict[str, Any]:
    """Monthly sentiment buckets plus a trend verdict over the last quarter.

    Gives the scenario engine a quarter-long view instead of only the most
    recent headlines: average sentiment per month and whether coverage has been
    improving or worsening since the last reported quarter.
    """
    buckets = []
    for (start, end), articles in zip(windows, results):
        scores = [a["sentiment"]["score"] for a in articles]
        buckets.append(
            {
                "label": start.strftime("%b"),
                "start": start.strftime("%Y-%m-%d"),
                "end": min(end, now).strftime("%Y-%m-%d"),
                "count": len(articles),
                "avgScore": round(sum(scores) / len(scores), 3) if scores else 0.0,
            }
        )

    non_empty = [b for b in buckets if b["count"] > 0]
    total = sum(b["count"] for b in non_empty)
    quarter_score = (
        round(sum(b["avgScore"] * b["count"] for b in non_empty) / total, 3) if total else 0.0
    )

    if len(non_empty) < 2:
        trend = "insufficient"
    else:
        diff = non_empty[-1]["avgScore"] - non_empty[0]["avgScore"]
        trend = "improving" if diff > 0.1 else "worsening" if diff < -0.1 else "stable"

    return {"buckets": buckets, "quarterScore": quarter_score, "trend": trend}


def clean_company_name(symbol: str, company_name: Optional[str] = None) -> str:
    base = symbol.split(".")[0]
    if not company_name:
        return base
    name = company_name
    # Strip common corporate suffixes that cause noise in search engines
    for suffix in ["LIMITED", "LTD", "LTD.", "CORP", "CORPORATION", "INC", "INC.", "PLC", "HOLDINGS", "GROUP", "CO", "CO."]:
        name = re.sub(rf"\b{suffix}\b", "", name, flags=re.IGNORECASE)
    name = re.sub(r"\s+", " ", name).strip()
    return name or base


def _is_spam_or_irrelevant(title: str, summary: str, base_symbol: str, clean_name: str) -> bool:
    """Filter out generic exchange directory spam and irrelevant aggregator articles."""
    lower_title = title.lower()
    lower_summary = summary.lower()
    
    # Generic SEO spam headlines from aggregators
    spam_patterns = [
        "national stock exchange of india limited (nse) share price",
        "bombay stock exchange (bse) share price",
        "share price bse - techgraph",
        "share price nse - techgraph",
    ]
    for sp in spam_patterns:
        if sp in lower_title:
            return True

    # Ensure the title or summary contains either the ticker base or the core company name
    symbol_match = base_symbol.lower() in lower_title or base_symbol.lower() in lower_summary
    name_tokens = [t.lower() for t in clean_name.split() if len(t) > 2]
    name_match = any(t in lower_title or t in lower_summary for t in name_tokens)
    
    # If neither symbol nor name appears in article, it's irrelevant
    if not symbol_match and not name_match:
        return True

    return False


def get_ticker_news(symbol: str, company_name: Optional[str] = None) -> dict[str, Any]:
    """Quarter-wide news + aggregate sentiment for a ticker symbol.

    Articles are gathered from a fresh recent-news query plus one query per
    month of the last quarter, deduplicated by headline, filtered for relevance,
    so the feed and the sentiment analysis both cover the whole last-quarter-to-present span.
    """
    base_symbol = symbol.split(".")[0]
    clean_name = clean_company_name(symbol, company_name)
    
    # Use clean specific search terms to avoid broad keyword dilution
    if clean_name and clean_name.lower() != base_symbol.lower():
        topics = [f'"{clean_name}"', "stock"]
    else:
        topics = [f'"{base_symbol}"', "stock"]

    now = datetime.now()
    windows = _month_windows(now)

    with ThreadPoolExecutor(max_workers=4) as pool:
        recent_future = pool.submit(fetch_stock_news, topics, 7, 100)
        window_futures = [pool.submit(fetch_news_window, topics, s, e, 100) for s, e in windows]
        recent = recent_future.result()
        results = [f.result() for f in window_futures]

    timeline = _timeline_from_windows(windows, results, now)

    seen: set[str] = set()
    articles = []
    for article in recent + [a for r in results for a in r]:
        title = (article["title"] or "").strip()
        summary = (article["summary"] or "").strip()
        key = title.lower()
        if not key or key in seen:
            continue
        if _is_spam_or_irrelevant(title, summary, base_symbol, clean_name):
            continue
        seen.add(key)
        articles.append(article)

    articles.sort(key=lambda a: a["published"] or "", reverse=True)
    articles = articles[:300]

    scores = [a["sentiment"]["score"] for a in articles]
    avg = round(sum(scores) / len(scores), 3) if scores else 0.0
    if avg > 0.1:
        overall = "positive"
    elif avg < -0.1:
        overall = "negative"
    else:
        overall = "neutral"

    counts = {"positive": 0, "neutral": 0, "negative": 0}
    for a in articles:
        counts[a["sentiment"]["label"]] += 1

    return {
        "symbol": symbol.upper(),
        "query": " ".join(topics),
        "days": 90,
        "articleCount": len(articles),
        "overallSentiment": {"score": avg, "label": overall, "counts": counts},
        "quarterTimeline": timeline,
        "articles": articles,
    }


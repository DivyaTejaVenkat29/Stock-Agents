"""Zerodha Live IPO Ingestion & Prospectus Analytics Service.

Scrapes and caches verified Indian IPO data directly from:
- https://zerodha.com/ipo/ (Live, Upcoming, and Closed Mainboard & SME IPOs)
- Direct RHP / Prospectus PDF links
- Verified Schedule (UPI Mandate cutoff, Allotment, Refund, Share Credit, Listing, Anchor 30d/90d lock-in)
- Issue Size, Fresh Issue, Offer for Sale (OFS), Price Band, and Lot Size
"""

from __future__ import annotations

import logging
import re
import time
from datetime import datetime
from typing import Any, Optional
import requests

try:
    from bs4 import BeautifulSoup
except ImportError:
    BeautifulSoup = None

logger = logging.getLogger("backend.zerodha_ipo")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

# In-memory cache with 5-minute TTL
_CACHE: dict[str, Any] = {
    "all_zerodha": None,
    "all_zerodha_ts": 0,
    "by_slug": {},
    "by_symbol": {},
}
CACHE_TTL_SECS = 300


def _get_session() -> requests.Session:
    s = requests.Session()
    s.headers.update(HEADERS)
    return s


def parse_zerodha_date(date_str: str) -> Optional[str]:
    """Parse dates like '24 Sep 2026', '01 Oct 2026', '24th – 28th Sep 2026'."""
    if not date_str or date_str.strip() in ["-", "TBD", "TBA", ""]:
        return None
    cleaned = re.sub(r"(st|nd|rd|th)", "", date_str.strip())
    # Match single date like '24 Sep 2026' or '01 Oct 2026'
    m_single = re.search(r"(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})", cleaned)
    if m_single:
        try:
            dt = datetime.strptime(f"{m_single.group(1)} {m_single.group(2)} {m_single.group(3)}", "%d %b %Y")
            return dt.strftime("%Y-%m-%d")
        except Exception:
            pass
    return None


def parse_zerodha_date_range(range_str: str) -> tuple[Optional[str], Optional[str]]:
    """Parse date range like '24th – 28th Sep 2026' or '29th Sep – 1st Oct 2026'."""
    if not range_str:
        return None, None
    cleaned = re.sub(r"(st|nd|rd|th)", "", range_str.strip()).replace("&ndash;", "-").replace("–", "-")
    
    # Format: 24 - 28 Sep 2026
    m1 = re.search(r"(\d{1,2})\s*-\s*(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})", cleaned)
    if m1:
        try:
            o_dt = datetime.strptime(f"{m1.group(1)} {m1.group(3)} {m1.group(4)}", "%d %b %Y")
            c_dt = datetime.strptime(f"{m1.group(2)} {m1.group(3)} {m1.group(4)}", "%d %b %Y")
            return o_dt.strftime("%Y-%m-%d"), c_dt.strftime("%Y-%m-%d")
        except Exception:
            pass

    # Format: 29 Sep - 1 Oct 2026
    m2 = re.search(r"(\d{1,2})\s+([A-Za-z]{3})\s*-\s*(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})", cleaned)
    if m2:
        try:
            o_dt = datetime.strptime(f"{m2.group(1)} {m2.group(2)} {m2.group(5)}", "%d %b %Y")
            c_dt = datetime.strptime(f"{m2.group(3)} {m2.group(4)} {m2.group(5)}", "%d %b %Y")
            return o_dt.strftime("%Y-%m-%d"), c_dt.strftime("%Y-%m-%d")
        except Exception:
            pass

    return None, None


def scrape_zerodha_ipo_detail(url: str, session: Optional[requests.Session] = None) -> dict[str, Any]:
    """Scrape detailed IPO prospectus, schedule, and issue breakdown from Zerodha single IPO page."""
    if session is None:
        session = _get_session()
    
    data: dict[str, Any] = {
        "zerodha_url": url,
        "prospectus_pdf_url": None,
        "schedule": {},
        "fresh_issue_cr": None,
        "ofs_size_cr": None,
        "issue_size_cr": None,
        "lot_size": None,
        "about_company": None,
        "anchor_lockin_30d": None,
        "anchor_lockin_90d": None,
        "upi_mandate_deadline": None,
        "allotment_date": None,
        "refund_date": None,
        "share_credit_date": None,
    }

    try:
        r = session.get(url, timeout=10)
        if r.status_code != 200:
            return data
        
        soup = BeautifulSoup(r.text, "html.parser")
        
        # 1. Prospectus PDF Link
        for a_tag in soup.find_all("a", href=True):
            href = a_tag["href"]
            if "pdf" in href.lower() or "prospectus" in a_tag.get_text(strip=True).lower() or "rhp" in href.lower():
                data["prospectus_pdf_url"] = href
                break
        
        # 2. About Company text
        about_h2 = soup.find(lambda tag: tag.name == "h2" and "about" in tag.get_text(strip=True).lower())
        if about_h2:
            p_next = about_h2.find_next("p")
            if p_next:
                data["about_company"] = p_next.get_text(strip=True)

        # 3. Schedule Table
        sched_table = soup.find("table", class_="ipo-schedule")
        if sched_table:
            for tr in sched_table.find_all("tr"):
                label_td = tr.find("td", class_="ipo-schedule-label")
                date_td = tr.find("td", class_="ipo-schedule-date")
                if label_td and date_td:
                    lbl = label_td.get_text(strip=True).lower()
                    dt_val = date_td.get_text(strip=True)
                    clean_dt = parse_zerodha_date(dt_val)
                    data["schedule"][lbl] = dt_val
                    
                    if "upi mandate" in lbl:
                        data["upi_mandate_deadline"] = dt_val
                    elif "allotment" in lbl:
                        data["allotment_date"] = clean_dt
                    elif "refund" in lbl:
                        data["refund_date"] = clean_dt
                    elif "share credit" in lbl:
                        data["share_credit_date"] = clean_dt
                    elif "anchor" in lbl and "50%" in lbl:
                        data["anchor_lockin_30d"] = clean_dt or dt_val
                    elif "anchor" in lbl and ("remaining" in lbl or "100%" in lbl):
                        data["anchor_lockin_90d"] = clean_dt or dt_val

        # 4. Issue Size breakdown table
        tables = soup.find_all("table")
        for tbl in tables:
            text = tbl.get_text().lower()
            if "funds raised" in text or "fresh issue" in text:
                for row in tbl.find_all("tr"):
                    tds = [c.get_text(strip=True) for c in row.find_all(["td", "th"])]
                    if len(tds) >= 2:
                        k, v = tds[0].lower(), tds[1]
                        m = re.search(r"(\d+(?:\.\d+)?)", v)
                        if m:
                            amt = float(m.group(1))
                            if "total issue" in k:
                                data["issue_size_cr"] = amt
                            elif "fresh issue" in k:
                                data["fresh_issue_cr"] = amt
                            elif "offer for sale" in k or "ofs" in k:
                                data["ofs_size_cr"] = amt

    except Exception as exc:
        logger.warning(f"Error scraping Zerodha IPO detail from {url}: {exc}")

    return data


def scrape_zerodha_ipo_homepage(session: Optional[requests.Session] = None) -> list[dict[str, Any]]:
    """Scrape all IPO listings directly from https://zerodha.com/ipo/."""
    if session is None:
        session = _get_session()

    url = "https://zerodha.com/ipo/"
    try:
        r = session.get(url, timeout=12)
        if r.status_code != 200:
            logger.warning(f"Failed to fetch Zerodha IPO page, status: {r.status_code}")
            return []
        
        soup = BeautifulSoup(r.text, "html.parser")
    except Exception as exc:
        logger.warning(f"Error requesting Zerodha IPO page: {exc}")
        return []

    results: list[dict[str, Any]] = []

    # Parse sections: #live-ipo, #upcoming-ipo, #closed-ipo
    sections = [
        ("OPEN", soup.find("div", id="live-ipo")),
        ("UPCOMING", soup.find("div", id="upcoming-ipo")),
        ("CLOSED", soup.find("div", id="closed-ipo")),
    ]

    for status_key, section_div in sections:
        if not section_div:
            continue
        
        table = section_div.find("table")
        if not table:
            continue

        for row in table.find_all("tr"):
            cells = row.find_all("td")
            if len(cells) < 4:
                continue

            # Logo & URL
            logo_url = None
            logo_img = cells[0].find("img")
            if logo_img and logo_img.get("src"):
                logo_url = logo_img["src"]

            # Name, Symbol, Type, Detail Link
            name_cell = cells[1]
            a_tag = name_cell.find("a")
            detail_rel_url = a_tag["href"] if a_tag and a_tag.get("href") else None
            detail_url = f"https://zerodha.com{detail_rel_url}" if detail_rel_url and detail_rel_url.startswith("/") else detail_rel_url

            sym_elem = name_cell.find("span", class_="ipo-symbol")
            symbol = sym_elem.get_text(strip=True) if sym_elem else None
            # Clean symbol from inner tags
            if symbol:
                symbol = symbol.replace("Mainboard", "").replace("SME", "").strip()

            type_elem = name_cell.find("span", class_="ipo-type")
            board_type = type_elem.get_text(strip=True).upper() if type_elem else "MAINBOARD"
            category = "SME" if "SME" in board_type else "MID_CAP"

            name_elem = name_cell.find("span", class_="ipo-name")
            company_name = name_elem.get_text(strip=True) if name_elem else (symbol or "IPO")
            if not (company_name.endswith("Ltd") or company_name.endswith("Limited")):
                company_name = f"{company_name} Ltd"

            # Dates
            date_cell = cells[2].get_text(strip=True)
            open_date, close_date = parse_zerodha_date_range(date_cell)

            listing_cell = cells[3].get_text(strip=True)
            listing_date = parse_zerodha_date(listing_cell)

            # Price Range
            price_cell = cells[4].get_text(strip=True) if len(cells) >= 5 else ""
            prices = re.findall(r"₹?\s*(\d+(?:\.\d+)?)", price_cell)
            p_min, p_max = None, None
            if len(prices) >= 2:
                p_min = float(prices[0])
                p_max = float(prices[1])
            elif len(prices) == 1:
                p_min = float(prices[0])
                p_max = float(prices[0])

            ipo_record: dict[str, Any] = {
                "id": hash(f"zerodha_{company_name}") % 1000000 + 500000,
                "company_name": company_name,
                "symbol": symbol,
                "category": category,
                "segment": "SME" if category == "SME" else "MAINBOARD",
                "status": status_key,
                "issue_price_min": p_min,
                "issue_price_max": p_max,
                "open_date": open_date,
                "close_date": close_date,
                "listing_date": listing_date,
                "logo_url": logo_url,
                "zerodha_url": detail_url,
                "data_source": "Zerodha.com/ipo",
            }

            results.append(ipo_record)

    logger.info(f"🚀 [Zerodha IPO] Scraped {len(results)} IPO listings from Zerodha.com/ipo")
    return results


def get_all_zerodha_ipos(limit: int = 100, mainboard_only: bool = False, force_refresh: bool = False) -> list[dict[str, Any]]:
    """Fetch all standardized real IPOs scraped live from Zerodha.com/ipo with caching."""
    global _CACHE
    now = time.time()

    if not force_refresh and _CACHE["all_zerodha"] is not None and (now - _CACHE["all_zerodha_ts"]) < CACHE_TTL_SECS:
        results = _CACHE["all_zerodha"]
        if mainboard_only:
            return [i for i in results if i.get("segment") == "MAINBOARD"][:limit]
        return results[:limit]

    session = _get_session()
    records = scrape_zerodha_ipo_homepage(session)

    if records:
        _CACHE["all_zerodha"] = records
        _CACHE["all_zerodha_ts"] = now
        for r in records:
            if r.get("symbol"):
                _CACHE["by_symbol"][r["symbol"].upper()] = r
            if r.get("company_name"):
                slug = re.sub(r"[^a-zA-Z0-9]", "", r["company_name"].lower())
                _CACHE["by_slug"][slug] = r

    if mainboard_only:
        return [i for i in records if i.get("segment") == "MAINBOARD"][:limit]
    return records[:limit]

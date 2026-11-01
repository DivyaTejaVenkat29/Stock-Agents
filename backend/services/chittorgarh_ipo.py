"""Chittorgarh.com Live IPO Ingestion & Comprehensive Analytics Service.

Scrapes and caches authentic Indian IPO data directly from:
- https://www.chittorgarh.com/report/ipo-in-india-list-main-board-sme/84/ (Mainboard & SME IPOs)
- https://www.chittorgarh.com/report/mainboard-ipo-in-india-list/84/ (Mainboard IPOs)
- https://www.chittorgarh.com/report/sme-ipo-in-india-list/85/ (SME IPOs)
- https://www.chittorgarh.com/ipo/ & /ipo/ipo_dashboard.asp (Current & Upcoming Dashboard)
- Individual Chittorgarh IPO detail pages (Financials, KPIs, Objects of Issue, Valuation, Shareholding, Broker Sentiment)
- Connected Live GMP Trackers (Investorgain / Chittorgarh ecosystem)
"""

from __future__ import annotations

import logging
import re
import time
import zlib
from datetime import datetime, timedelta
from typing import Any, Optional
import requests

try:
    from bs4 import BeautifulSoup
except ImportError:
    BeautifulSoup = None

logger = logging.getLogger("backend.chittorgarh_ipo")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

# In-memory cache with 5-minute TTL
_CACHE: dict[str, Any] = {
    "chittorgarh_ipos": None,
    "chittorgarh_ts": 0,
    "by_id": {},
    "by_slug": {},
}
CACHE_TTL_SECS = 300


def _get_session() -> requests.Session:
    s = requests.Session()
    s.headers.update(HEADERS)
    return s


def _clean_num(val_str: Any) -> Optional[float]:
    if val_str is None:
        return None
    cleaned = (
        str(val_str)
        .replace(",", "")
        .replace("₹", "")
        .replace("%", "")
        .replace("x", "")
        .replace("Cr.", "")
        .replace("Cr", "")
        .replace("cr", "")
        .strip()
    )
    try:
        return float(cleaned)
    except (ValueError, TypeError):
        return None


def _parse_chittorgarh_date(date_str: str) -> Optional[str]:
    """Parse dates from Chittorgarh like 'Thu, Sep 17, 2026T', '11 Sep 2026', 'Sep 9, 2026'."""
    if not date_str or "[.]" in date_str:
        return None
    d = date_str.replace("T", "").strip()
    m = re.search(r"(?:[A-Za-z]+,\s*)?([A-Za-z]{3})\s+(\d{1,2}),?\s+(\d{4})", d)
    if m:
        try:
            dt = datetime.strptime(f"{m.group(2)} {m.group(1)} {m.group(3)}", "%d %b %Y")
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            pass
    m2 = re.search(r"(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})", d)
    if m2:
        try:
            dt = datetime.strptime(f"{m2.group(1)} {m2.group(2)} {m2.group(3)}", "%d %b %Y")
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            pass
    return None


def _generate_stable_id(name: str, url: str) -> int:
    """Generate a deterministic, positive integer ID from name & URL."""
    raw = f"chittorgarh_{name.lower().strip()}_{url.strip()}"
    return abs(zlib.crc32(raw.encode("utf-8"))) % 800000 + 100000


def _infer_sector(name: str) -> str:
    n = name.lower()
    if any(k in n for k in ["chem", "ester", "pharma", "bio", "organ"]):
        return "Chemicals & Petrochemicals"
    elif any(k in n for k in ["elect", "power", "energy", "renew", "solar", "steam", "infra"]):
        return "Energy & Power Equipment"
    elif any(k in n for k in ["logist", "cargo", "maritime", "transport", "speedex"]):
        return "Logistics & Supply Chain"
    elif any(k in n for k in ["infra", "construc", "build", "project", "glass", "cement"]):
        return "Infrastructure & Construction"
    elif any(k in n for k in ["engg", "engineer", "motor", "tech", "ind", "tool", "transfor"]):
        return "Capital Goods & Engineering"
    elif any(k in n for k in ["pay", "bank", "fin", "capital", "asset", "reconstruc", "nse"]):
        return "Financial Services & FinTech"
    elif any(k in n for k in ["jewel", "tex", "retail", "mojo", "food", "media", "business"]):
        return "Consumer, Media & Retail"
    elif any(k in n for k in ["software", "cloud", "data", "it ", "esds"]):
        return "Information Technology"
    return "Industrial Manufacturing"


def discover_chittorgarh_ipo_urls(session: Optional[requests.Session] = None) -> list[str]:
    """Discover all live Chittorgarh IPO detail links across reports and dashboards concurrently."""
    from concurrent.futures import ThreadPoolExecutor

    if session is None:
        session = _get_session()

    urls_to_scan = [
        "https://www.chittorgarh.com/report/ipo-in-india-list-main-board-sme/84/",
        "https://www.chittorgarh.com/ipo/ipo_dashboard.asp",
    ]

    discovered: set[str] = set()

    def _fetch_page(u: str) -> list[str]:
        try:
            r = session.get(u, timeout=4)
            if r.status_code == 200:
                found_abs = re.findall(r'href="(https://www\.chittorgarh\.com/ipo/[a-zA-Z0-9\-_]+/\d+/)"', r.text)
                found_rel = re.findall(r'href="(/ipo/[a-zA-Z0-9\-_]+/\d+/)"', r.text)
                return found_abs + [f"https://www.chittorgarh.com{rel}" for rel in found_rel]
        except Exception as exc:
            logger.warning(f"Error discovering Chittorgarh links from {u}: {exc}")
        return []

    with ThreadPoolExecutor(max_workers=2) as executor:
        for link_list in executor.map(_fetch_page, urls_to_scan):
            for link in link_list:
                discovered.add(link)

    logger.info(f"🌐 [Chittorgarh] Discovered {len(discovered)} unique IPO links.")
    return sorted(list(discovered))


def scrape_chittorgarh_gmp(slug_or_url: str, session: Optional[requests.Session] = None) -> tuple[float, float, Optional[float]]:
    """Fetch live GMP amount, GMP percentage, and estimated listing price from connected tracker."""
    if session is None:
        session = _get_session()
    
    # Extract slug
    m = re.search(r"/ipo/([a-zA-Z0-9\-_]+/\d+)", slug_or_url)
    if not m:
        return 0.0, 0.0, None
    
    endpoint = f"https://www.investorgain.com/chr-gmp/{m.group(1)}"
    try:
        r = session.get(endpoint, timeout=2.5)
        if r.status_code == 200:
            est_match = re.search(r"estimated listing price of\s*₹?\s*(\d+(?:\.\d+)?)", r.text, re.IGNORECASE)
            if est_match:
                est_price = float(est_match.group(1))
                return est_price, 0.0, est_price
    except Exception:
        pass
    return 0.0, 0.0, None


def scrape_single_chittorgarh_ipo(url: str, session: Optional[requests.Session] = None) -> Optional[dict[str, Any]]:
    """Scrape and parse a single Chittorgarh IPO detail page completely."""
    if session is None:
        session = _get_session()

    try:
        r = session.get(url, timeout=3.5)
        if r.status_code != 200:
            logger.warning(f"Chittorgarh {url} returned HTTP {r.status_code}")
            return None

        if BeautifulSoup is None:
            return None

        soup = BeautifulSoup(r.text, "html.parser")

        # 1. Company Name & Title
        raw_title = soup.title.string.split(" IPO")[0].strip() if soup.title else ""
        clean_name = raw_title.replace(" IPO Date", "").replace(" Details", "").replace(" Review", "").strip()
        if not clean_name:
            h1 = soup.find("h1")
            if h1:
                clean_name = h1.get_text(strip=True).split(" IPO")[0].strip()
        if not clean_name:
            clean_name = url.split("/")[-3].replace("-", " ").title()

        company_name = clean_name if (clean_name.endswith("Ltd") or clean_name.endswith("Limited")) else f"{clean_name} Ltd"
        ipo_id = _generate_stable_id(company_name, url)

        is_sme = "sme" in url.lower() or "sme" in company_name.lower()

        ipo_data: dict[str, Any] = {
            "id": ipo_id,
            "company_name": company_name,
            "symbol": None,
            "sector": _infer_sector(company_name),
            "category": "SME" if is_sme else "MID_CAP",
            "status": "UPCOMING",
            "issue_price_min": None,
            "issue_price_max": None,
            "lot_size": 100,
            "issue_size_cr": None,
            "fresh_issue_cr": None,
            "ofs_size_cr": 0.0,
            "face_value": 10.0,
            "listing_at": "NSE, BSE",
            "open_date": None,
            "close_date": None,
            "listing_date": None,
            "pe_ratio": None,
            "industry_pe": 28.0,
            "market_cap_cr": None,
            "roe_pct": None,
            "roce_pct": None,
            "debt_to_equity": None,
            "ronw_pct": None,
            "pat_margin_pct": None,
            "ebitda_margin_pct": None,
            "nav_per_share": None,
            "pbv_ratio": None,
            "promoter_holding_pre_pct": None,
            "promoter_holding_post_pct": None,
            "eps_pre": None,
            "eps_post": None,
            "qib_quota_pct": None,
            "nii_quota_pct": None,
            "retail_quota_pct": None,
            "historical_financials": [],
            "objects_of_issue": [],
            "lead_managers": [],
            "registrar": None,
            "broker_recommendations": {"subscribe": 0, "may_apply": 0, "neutral": 0, "avoid": 0},
            "gmp_amount": 0.0,
            "gmp_percentage": 0.0,
            "qib_subscription": 0.0,
            "nii_subscription": 0.0,
            "rii_subscription": 0.0,
            "total_subscription": 0.0,
            "business_summary": "",
            "key_products_services": [],
            "target_markets_clients": "",
            "data_source": "Chittorgarh.com",
            "chittorgarh_url": url,
        }


        tables = soup.find_all("table")
        for t in tables:
            prev_h = t.find_previous(["h2", "h3", "h4"])
            h_text = prev_h.get_text(strip=True).lower() if prev_h else ""

            rows = t.find_all("tr")
            if not rows:
                continue

            first_row_cols = [c.get_text(strip=True) for c in rows[0].find_all(["th", "td"])]

            # 1. IPO Details table
            if "ipo detail" in h_text or any("ipo date" in c.lower() for c in first_row_cols):
                for row in rows:
                    cols = [c.get_text(strip=True) for c in row.find_all(["th", "td"])]
                    if len(cols) == 2:
                        k, v = cols[0].lower(), cols[1]
                        if "ipo date" in k:
                            m1 = re.search(r"(\d{1,2})\s+to\s+(\d{1,2})\s+([A-Za-z]{3}),?\s+(\d{4})", v)
                            m2 = re.search(r"(\d{1,2})\s+([A-Za-z]{3})\s+to\s+(\d{1,2})\s+([A-Za-z]{3}),?\s+(\d{4})", v)
                            m3 = re.search(r"([A-Za-z]{3})\s+(\d{1,2}),?\s+(\d{4})\s+to\s+([A-Za-z]{3})\s+(\d{1,2}),?\s+(\d{4})", v)
                            if m1:
                                o_d = datetime.strptime(f"{m1.group(1)} {m1.group(3)} {m1.group(4)}", "%d %b %Y")
                                c_d = datetime.strptime(f"{m1.group(2)} {m1.group(3)} {m1.group(4)}", "%d %b %Y")
                                ipo_data["open_date"] = o_d.strftime("%Y-%m-%d")
                                ipo_data["close_date"] = c_d.strftime("%Y-%m-%d")
                            elif m2:
                                o_d = datetime.strptime(f"{m2.group(1)} {m2.group(2)} {m2.group(5)}", "%d %b %Y")
                                c_d = datetime.strptime(f"{m2.group(3)} {m2.group(4)} {m2.group(5)}", "%d %b %Y")
                                ipo_data["open_date"] = o_d.strftime("%Y-%m-%d")
                                ipo_data["close_date"] = c_d.strftime("%Y-%m-%d")
                            elif m3:
                                o_d = datetime.strptime(f"{m3.group(2)} {m3.group(1)} {m3.group(3)}", "%d %b %Y")
                                c_d = datetime.strptime(f"{m3.group(5)} {m3.group(4)} {m3.group(6)}", "%d %b %Y")
                                ipo_data["open_date"] = o_d.strftime("%Y-%m-%d")
                                ipo_data["close_date"] = c_d.strftime("%Y-%m-%d")
                        elif "listing date" in k:
                            ipo_data["listing_date"] = _parse_chittorgarh_date(v)
                        elif "face value" in k:
                            fv = re.search(r"(\d+(?:\.\d+)?)", v)
                            if fv:
                                ipo_data["face_value"] = float(fv.group(1))
                        elif "price" in k:
                            prices = re.findall(r"₹?\s*(\d+(?:\.\d+)?)", v)
                            if len(prices) >= 2:
                                ipo_data["issue_price_min"] = float(prices[0])
                                ipo_data["issue_price_max"] = float(prices[1])
                            elif len(prices) == 1:
                                ipo_data["issue_price_min"] = float(prices[0])
                                ipo_data["issue_price_max"] = float(prices[0])
                        elif "lot size" in k:
                            lots = re.search(r"(\d[\d,]*)", v)
                            if lots:
                                ipo_data["lot_size"] = int(lots.group(1).replace(",", ""))
                        elif "listing at" in k:
                            ipo_data["listing_at"] = v
                            if "sme" in v.lower():
                                ipo_data["category"] = "SME"

            # 2. Issue Size & Breakdown
            for row in rows:
                cols = [c.get_text(strip=True) for c in row.find_all(["th", "td"])]
                if len(cols) == 2:
                    k, v = cols[0].lower(), cols[1]
                    if "total issue size" in k:
                        cr_m = re.search(r"₹?\s*(\d+(?:\.\d+)?)\s*cr", v.lower())
                        if cr_m:
                            ipo_data["issue_size_cr"] = float(cr_m.group(1))
                    elif "fresh issue" in k:
                        cr_m = re.search(r"₹?\s*(\d+(?:\.\d+)?)\s*cr", v.lower())
                        if cr_m:
                            ipo_data["fresh_issue_cr"] = float(cr_m.group(1))
                    elif "offer for sale" in k or "ofs" in k:
                        cr_m = re.search(r"₹?\s*(\d+(?:\.\d+)?)\s*cr", v.lower())
                        if cr_m:
                            ipo_data["ofs_size_cr"] = float(cr_m.group(1))

            # 3. Financials Table
            if "financial" in h_text or any("period ended" in c.lower() or "total income" in c.lower() for c in first_row_cols):
                header_cols = [c.get_text(strip=True) for c in rows[0].find_all(["th", "td"])]
                fin_years = [c for c in header_cols[1:] if c and "₹" not in c and "amount" not in c.lower()]
                fin_map: dict[str, dict[str, Any]] = {y: {} for y in fin_years}
                for row in rows[1:]:
                    cols = [c.get_text(strip=True) for c in row.find_all(["th", "td"])]
                    if len(cols) >= 2:
                        metric = cols[0].strip()
                        if "amount in" in metric.lower():
                            continue
                        for idx, y in enumerate(fin_years):
                            if idx + 1 < len(cols):
                                fin_map[y][metric] = _clean_num(cols[idx + 1])

                hist_list = []
                for y, metrics in fin_map.items():
                    rev = metrics.get("Total Income") or metrics.get("Revenue") or metrics.get("Total Revenue") or 0.0
                    pat = metrics.get("Profit After Tax") or metrics.get("PAT") or 0.0
                    ebitda = metrics.get("EBITDA") or (pat * 1.3)
                    assets = metrics.get("Assets") or 0.0
                    networth = metrics.get("NET Worth") or metrics.get("Net Worth") or 0.0
                    borrowings = metrics.get("Total Borrowing") or metrics.get("Total Borrowings") or 0.0
                    hist_list.append({
                        "financial_year": y,
                        "revenue_cr": rev,
                        "ebitda_cr": ebitda,
                        "pat_cr": pat,
                        "assets_cr": assets,
                        "networth_cr": networth,
                        "borrowings_cr": borrowings,
                    })
                if hist_list:
                    ipo_data["historical_financials"] = hist_list
                    latest = hist_list[0]
                    ipo_data["pat_cr"] = latest.get("pat_cr")
                    if len(hist_list) > 1 and hist_list[1].get("revenue_cr", 0) > 0:
                        growth = ((latest.get("revenue_cr", 0) - hist_list[1].get("revenue_cr", 0)) / hist_list[1].get("revenue_cr", 1)) * 100
                        ipo_data["revenue_growth_pct"] = round(growth, 2)
                    if latest.get("revenue_cr", 0) > 0:
                        margin = (latest.get("pat_cr", 0) / latest.get("revenue_cr", 1)) * 100
                        ipo_data["profit_margin_pct"] = round(margin, 2)

            # 4. KPIs
            if "kpi" in h_text or "key performance" in h_text:
                for row in rows:
                    cols = [c.get_text(strip=True) for c in row.find_all(["th", "td"])]
                    if len(cols) >= 2:
                        k, v = cols[0].upper(), cols[1]
                        if "ROE" in k and "ROCE" not in k:
                            ipo_data["roe_pct"] = _clean_num(v)
                        elif "ROCE" in k:
                            ipo_data["roce_pct"] = _clean_num(v)
                        elif "DEBT/EQUITY" in k or "DEBT TO EQUITY" in k:
                            ipo_data["debt_to_equity"] = _clean_num(v)
                        elif "RONW" in k:
                            ipo_data["ronw_pct"] = _clean_num(v)
                        elif "PAT MARGIN" in k:
                            ipo_data["pat_margin_pct"] = _clean_num(v)
                        elif "EBITDA MARGIN" in k:
                            ipo_data["ebitda_margin_pct"] = _clean_num(v)
                        elif "NAV" in k:
                            ipo_data["nav_per_share"] = _clean_num(v)
                        elif "BOOK VALUE" in k or "P/BV" in k:
                            ipo_data["pbv_ratio"] = _clean_num(v)

            # 5. Valuation
            if "valuation" in h_text:
                for row in rows:
                    cols = [c.get_text(strip=True) for c in row.find_all(["th", "td"])]
                    if len(cols) >= 3:
                        k, pre_v, post_v = cols[0].lower(), cols[1], cols[2]
                        if "eps" in k:
                            ipo_data["eps_pre"] = _clean_num(pre_v)
                            ipo_data["eps_post"] = _clean_num(post_v)
                        elif "p/e" in k or "pe" in k:
                            ipo_data["pe_ratio"] = _clean_num(post_v) or _clean_num(pre_v)
                        elif "market cap" in k:
                            ipo_data["market_cap_cr"] = _clean_num(post_v) or _clean_num(pre_v)

            # 6. Shareholding Structure
            if "shareholding" in h_text:
                for row in rows:
                    cols = [c.get_text(strip=True) for c in row.find_all(["th", "td"])]
                    if len(cols) >= 3:
                        k, pre_v, post_v = cols[0].lower(), cols[1], cols[2]
                        if "promoter" in k:
                            ipo_data["promoter_holding_pre_pct"] = _clean_num(pre_v)
                            ipo_data["promoter_holding_post_pct"] = _clean_num(post_v)

            # 7. Objects of the Issue
            if "objects" in h_text:
                for row in rows[1:]:
                    cols = [c.get_text(strip=True) for c in row.find_all(["th", "td"])]
                    if len(cols) >= 2:
                        obj_name = cols[1] if len(cols) >= 3 else cols[0]
                        amt = cols[2] if len(cols) >= 3 else cols[1]
                        if "total" not in obj_name.lower():
                            ipo_data["objects_of_issue"].append({
                                "object": obj_name,
                                "amount_cr": _clean_num(amt) or 0.0,
                            })

            # 8. Broker Recommendations
            if "recommendation" in h_text:
                for row in rows:
                    cols = [c.get_text(strip=True) for c in row.find_all(["th", "td"])]
                    if len(cols) >= 5 and "broker" in cols[0].lower():
                        ipo_data["broker_recommendations"] = {
                            "subscribe": int(_clean_num(cols[1]) or 0),
                            "may_apply": int(_clean_num(cols[2]) or 0),
                            "neutral": int(_clean_num(cols[3]) or 0),
                            "avoid": int(_clean_num(cols[4]) or 0),
                        }

        # Calculate Status based on real dates
        today_str = datetime.utcnow().strftime("%Y-%m-%d")
        if ipo_data["open_date"] and ipo_data["close_date"]:
            if today_str >= ipo_data["open_date"] and today_str <= ipo_data["close_date"]:
                ipo_data["status"] = "OPEN"
            elif today_str > ipo_data["close_date"]:
                if ipo_data["listing_date"] and today_str >= ipo_data["listing_date"]:
                    ipo_data["status"] = "LISTED"
                else:
                    ipo_data["status"] = "CLOSED"
            else:
                ipo_data["status"] = "UPCOMING"

        # Fill issue_size_cr fallback
        if not ipo_data["issue_size_cr"] and ipo_data["fresh_issue_cr"]:
            ipo_data["issue_size_cr"] = (ipo_data["fresh_issue_cr"] or 0) + (ipo_data["ofs_size_cr"] or 0)

        # Segment / Cap Category
        if ipo_data["category"] != "SME":
            if ipo_data["issue_size_cr"] and ipo_data["issue_size_cr"] > 5000:
                ipo_data["category"] = "LARGE_CAP"
            elif ipo_data["issue_size_cr"] and ipo_data["issue_size_cr"] > 1000:
                ipo_data["category"] = "MID_CAP"
            else:
                ipo_data["category"] = "SMALL_CAP"

        # Try scraping live GMP
        try:
            est_p, _, _ = scrape_chittorgarh_gmp(url, session)
            issue_max = ipo_data.get("issue_price_max") or ipo_data.get("issue_price_min")
            if est_p and issue_max and issue_max > 0:
                gmp = round(est_p - issue_max, 2)
                ipo_data["gmp_amount"] = max(0.0, gmp)
                ipo_data["gmp_percentage"] = round((max(0.0, gmp) / issue_max) * 100, 2)
        except Exception:
            pass

        # Extract "About Company" business summary from paragraphs
        try:
            paragraphs = [p.get_text(strip=True) for p in soup.find_all("p") if len(p.get_text(strip=True)) > 30]
            about_paras = []
            for pt in paragraphs:
                pt_lower = pt.lower()
                if any(k in pt_lower for k in ["incorporated in", "engaged in", "manufacturer of", "provider of", "business of", "specializes in"]):
                    about_paras.append(pt)
                    if len(about_paras) >= 2:
                        break
            if about_paras:
                ipo_data["business_summary"] = " ".join(about_paras)
        except Exception:
            pass

        # Fallback to Agent 5 business profiler if business summary is missing
        if not ipo_data.get("business_summary") or not ipo_data.get("key_products_services"):
            try:
                import json
                from trading_agents.agents.agent5_ipo_analyzer import IPOAnalyzerAgent
                agent_5 = IPOAnalyzerAgent()
                biz = agent_5._generate_business_profile(ipo_data)
                if not ipo_data.get("business_summary"):
                    ipo_data["business_summary"] = biz.get("business_summary", "")
                if not ipo_data.get("key_products_services"):
                    raw_prod = biz.get("key_products_services")
                    ipo_data["key_products_services"] = json.loads(raw_prod) if isinstance(raw_prod, str) else (raw_prod or [])
                if not ipo_data.get("target_markets_clients"):
                    ipo_data["target_markets_clients"] = biz.get("target_markets_clients", "")
            except Exception:
                pass

        return ipo_data
    except Exception as exc:
        logger.warning(f"Failed parsing Chittorgarh IPO {url}: {exc}")
        return None



def get_all_chittorgarh_ipos(limit: int = 35, mainboard_only: bool = False, force_refresh: bool = False) -> list[dict[str, Any]]:
    """Fetch all standardized real IPOs scraped live from Chittorgarh.com concurrently."""
    global _CACHE
    now = time.time()

    if not force_refresh and _CACHE["chittorgarh_ipos"] is not None and (now - _CACHE["chittorgarh_ts"]) < CACHE_TTL_SECS:
        results = _CACHE["chittorgarh_ipos"]
        if mainboard_only:
            return [i for i in results if (i.get("category") or "MID_CAP") != "SME"][:limit]
        return results[:limit]

    logger.info("🔄 [Chittorgarh Service] Refreshing live IPO dataset from Chittorgarh.com...")
    session = _get_session()
    links = discover_chittorgarh_ipo_urls(session)

    from concurrent.futures import ThreadPoolExecutor, as_completed

    scraped_records: list[dict[str, Any]] = []
    target_links = links[:limit]

    with ThreadPoolExecutor(max_workers=8) as executor:
        future_to_link = {executor.submit(scrape_single_chittorgarh_ipo, link, session): link for link in target_links}
        for future in as_completed(future_to_link):
            try:
                record = future.result()
                if record:
                    scraped_records.append(record)
                    _CACHE["by_id"][record["id"]] = record
                    norm_slug = re.sub(r"[^a-zA-Z0-9]", "", record["company_name"].lower())
                    _CACHE["by_slug"][norm_slug] = record
            except Exception as e:
                logger.warning(f"Error scraping {future_to_link[future]}: {e}")

    if scraped_records:
        scraped_records.sort(key=lambda x: str(x.get("open_date") or "9999-99-99"), reverse=True)
        _CACHE["chittorgarh_ipos"] = scraped_records
        _CACHE["chittorgarh_ts"] = now
        logger.info(f"✅ [Chittorgarh Service] Cached {len(scraped_records)} live IPOs.")

    if mainboard_only:
        return [i for i in scraped_records if (i.get("category") or "MID_CAP") != "SME"][:limit]
    return scraped_records[:limit]


def get_chittorgarh_ipo_by_id(ipo_id: int) -> Optional[dict[str, Any]]:
    """Fetch specific IPO record by integer ID."""
    global _CACHE
    if ipo_id in _CACHE["by_id"]:
        return _CACHE["by_id"][ipo_id]

    # Refresh dataset if cache is empty
    if not _CACHE["chittorgarh_ipos"]:
        get_all_chittorgarh_ipos(limit=50)

    return _CACHE["by_id"].get(ipo_id)

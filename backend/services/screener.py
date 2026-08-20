"""Fallback data provider for Indian equities using Screener.in."""

from __future__ import annotations

import math
import re
import urllib.request
from typing import Any, Optional

import pandas as pd
from bs4 import BeautifulSoup


def _clean_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        f = float(str(val).replace(",", "").replace("%", "").strip())
        if math.isnan(f) or math.isinf(f):
            return None
        return f
    except (ValueError, TypeError):
        return None


def fetch_screener_data(symbol: str) -> dict[str, Any]:
    """Fetch structured quarterly results and company stats from Screener.in for an Indian ticker."""
    clean_sym = symbol.upper().replace(".NS", "").replace(".BO", "").strip()
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/124.0.0.0 Safari/537.36"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
    }

    # Screener URLs: try consolidated first, then standalone
    urls = [
        f"https://www.screener.in/company/{clean_sym}/consolidated/",
        f"https://www.screener.in/company/{clean_sym}/",
    ]

    for url in urls:
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=8) as response:
                html = response.read().decode("utf-8", errors="ignore")

            soup = BeautifulSoup(html, "html.parser")
            
            # Check if valid company page loaded
            company_title_el = soup.find("h1", class_="show-from-tablet") or soup.find("h1")
            company_name = company_title_el.get_text(strip=True) if company_title_el else clean_sym

            # 1. Parse Key Ratios / Stats
            stats: dict[str, Any] = {
                "symbol": f"{clean_sym}.NS",
                "shortName": company_name,
                "currency": "INR",
            }
            top_ratios = soup.find("ul", id="top-ratios")
            if top_ratios:
                for li in top_ratios.find_all("li"):
                    name_el = li.find("span", class_="name")
                    val_el = li.find("span", class_="nowrap value") or li.find("span", class_="value")
                    if name_el and val_el:
                        name = name_el.get_text(strip=True).lower()
                        num_el = val_el.find("span", class_="number")
                        raw_num = num_el.get_text(strip=True) if num_el else val_el.get_text(strip=True)
                        parsed_num = _clean_float(raw_num)

                        if "market cap" in name and parsed_num is not None:
                            stats["marketCap"] = parsed_num * 1e7  # Cr to INR
                        elif "current price" in name and parsed_num is not None:
                            stats["lastPrice"] = parsed_num
                        elif "high / low" in name:
                            nums = [s.get_text(strip=True) for s in val_el.find_all("span", class_="number")]
                            if len(nums) >= 2:
                                stats["yearHigh"] = _clean_float(nums[0])
                                stats["yearLow"] = _clean_float(nums[1])
                        elif "stock p/e" in name and parsed_num is not None:
                            stats["trailingPE"] = parsed_num
                        elif "book value" in name and parsed_num is not None:
                            stats["priceToBook"] = None  # can derive if lastPrice available
                        elif "dividend yield" in name and parsed_num is not None:
                            stats["dividendYield"] = parsed_num / 100.0

            # 2. Parse Quarterly Results Table
            sec = soup.find("section", id="quarters")
            quarters: list[dict[str, Any]] = []
            if sec:
                table = sec.find("table")
                if table:
                    thead = table.find("thead")
                    headers_row = [th.get_text(strip=True) for th in thead.find_all("th")] if thead else []
                    # Column 0 is metric name, rest are quarters (e.g. 'Jun 2023', ..., 'Jun 2026')
                    period_cols = headers_row[1:] if len(headers_row) > 1 else []

                    tbody = table.find("tbody")
                    data_by_row: dict[str, list[str]] = {}
                    if tbody:
                        for tr in tbody.find_all("tr"):
                            tds = [td.get_text(strip=True).replace(",", "") for td in tr.find_all("td")]
                            if tds:
                                row_title = re.sub(r"[^a-zA-Z0-9 ]", "", tds[0]).strip().lower()
                                data_by_row[row_title] = tds[1:]

                    for idx, period_label in enumerate(period_cols):
                        try:
                            ts = pd.to_datetime(period_label)
                            period_str = (ts + pd.offsets.MonthEnd(0)).strftime("%Y-%m-%d")
                            clean_label = ts.strftime("%b %Y")
                        except Exception:
                            continue

                        def get_metric(keyword: str, multiplier: float = 1e7) -> Optional[float]:
                            for k, vals in data_by_row.items():
                                if keyword in k and idx < len(vals):
                                    v = _clean_float(vals[idx])
                                    return (v * multiplier) if v is not None else None
                            return None

                        sales = get_metric("sales")
                        net_profit = get_metric("net profit")
                        op_profit = get_metric("operating profit")
                        expenses = get_metric("expenses")
                        eps = get_metric("eps", multiplier=1.0)
                        gross_profit = (sales - expenses) if (sales is not None and expenses is not None) else None

                        if sales is not None or net_profit is not None:
                            quarters.append(
                                {
                                    "period": period_str,
                                    "label": clean_label,
                                    "revenue": sales,
                                    "netIncome": net_profit,
                                    "grossProfit": gross_profit,
                                    "operatingIncome": op_profit,
                                    "eps": eps,
                                    "source": "screener.in",
                                }
                            )

            if quarters or stats.get("lastPrice") is not None:
                return {
                    "stats": stats,
                    "quarters": quarters,
                    "success": True,
                }
        except Exception:
            continue

    return {"stats": {}, "quarters": [], "success": False}

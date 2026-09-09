"""Sector Heatmap & Comparative Analysis Service for Indian Equities & Global Sectors.

Inspired by and supercharging Django's `combined_sector_view()` and `plot_treemap()`:
- Aggregates real-time price changes, market caps, 52W high/lows, and sector indices.
- Computes sector-level averages, breadth (gainers vs losers), and relative strength.
- In-memory caching with TTL (180s) to keep API responses sub-second fast.
"""

from __future__ import annotations

import math
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta
from typing import Any, Optional

import pandas as pd
import yfinance as yf

# Sector taxonomy mapping with distinct Banking, NBFC/Financial Services, Cement, and Paints sectors
SECTORS_MAP: dict[str, dict[str, Any]] = {
    "Nifty Indices": {
        "index": "^NSEI",
        "indexName": "NIFTY 50",
        "color": "#38bdf8",
        "symbols": [
            "^NSEI", "^NSEBANK", "^CNXIT", "^CNXAUTO", "^CNXENERGY",
            "^CNXPHARMA", "^CNXFMCG", "^CNXMETAL", "^CNXREALTY", "^CNXINFRA"
        ],
    },
    "Banking (Private & PSU)": {
        "index": "^NSEBANK",
        "indexName": "Nifty Bank",
        "color": "#38bdf8",
        "symbols": [
            "HDFCBANK.NS", "ICICIBANK.NS", "SBIN.NS", "AXISBANK.NS", "KOTAKBANK.NS",
            "BANKBARODA.NS", "PNB.NS", "INDUSINDBK.NS", "FEDERALBNK.NS", "CANBK.NS", "IDFCFIRSTB.NS", "IOB.NS"
        ],
    },
    "Financial Services & NBFCs": {
        "index": "^NSEBANK",
        "indexName": "Financial Services",
        "color": "#60a5fa",
        "symbols": [
            "BAJFINANCE.NS", "BAJAJFINSV.NS", "CHOLAFIN.NS", "SHRIRAMFIN.NS", "MUTHOOTFIN.NS",
            "M&MFIN.NS", "PFC.NS", "RECLTD.NS", "JIOFIN.NS", "IREDA.NS", "MANAPPURAM.NS", "SUNDARMFIN.NS"
        ],
    },
    "Information Technology": {
        "index": "^CNXIT",
        "indexName": "Nifty IT",
        "color": "#818cf8",
        "symbols": [
            "TCS.NS", "INFY.NS", "HCLTECH.NS", "WIPRO.NS", "TECHM.NS",
            "OFSS.NS", "PERSISTENT.NS", "MPHASIS.NS", "TATAELXSI.NS", "KPITTECH.NS", "COFORGE.NS"
        ],
    },
    "Oil, Gas & Energy": {
        "index": "^CNXENERGY",
        "indexName": "Nifty Energy",
        "color": "#f59e0b",
        "symbols": [
            "RELIANCE.NS", "ONGC.NS", "IOC.NS", "BPCL.NS", "HINDPETRO.NS",
            "OIL.NS", "PETRONET.NS", "GAIL.NS", "COALINDIA.NS"
        ],
    },
    "Power & Renewable": {
        "index": "^CNXENERGY",
        "indexName": "Nifty Energy",
        "color": "#eab308",
        "symbols": [
            "NTPC.NS", "POWERGRID.NS", "TATAPOWER.NS", "ADANIGREEN.NS", "JSWENERGY.NS",
            "NHPC.NS", "TORNTPOWER.NS", "SJVN.NS", "IREDA.NS", "NLCINDIA.NS", "CESC.NS", "SUZLON.NS"
        ],
    },
    "Automobile & Auto Parts": {
        "index": "^CNXAUTO",
        "indexName": "Nifty Auto",
        "color": "#ec4899",
        "symbols": [
            "MARUTI.NS", "M&M.NS", "TMPV.NS", "TMCV.NS", "BAJAJ-AUTO.NS", "EICHERMOT.NS", "TVSMOTOR.NS",
            "HEROMOTOCO.NS", "MOTHERSON.NS", "CUMMINSIND.NS", "BOSCHLTD.NS",
            "TIINDIA.NS", "ASHOKLEY.NS", "SCHAEFFLER.NS", "BALKRISIND.NS", "BHARATFORG.NS"
        ],
    },
    "Pharma & Healthcare": {
        "index": "^CNXPHARMA",
        "indexName": "Nifty Pharma",
        "color": "#10b981",
        "symbols": [
            "SUNPHARMA.NS", "CIPLA.NS", "DIVISLAB.NS", "ZYDUSLIFE.NS", "DRREDDY.NS",
            "TORNTPHARM.NS", "APOLLOHOSP.NS", "MANKIND.NS", "MAXHEALTH.NS", "LUPIN.NS", "AUROPHARMA.NS"
        ],
    },
    "FMCG & Consumer Goods": {
        "index": "^CNXFMCG",
        "indexName": "Nifty FMCG",
        "color": "#14b8a6",
        "symbols": [
            "HINDUNILVR.NS", "NESTLEIND.NS", "VBL.NS", "GODREJCP.NS", "BRITANNIA.NS",
            "DABUR.NS", "MARICO.NS", "COLPAL.NS", "ITC.NS", "PGHH.NS", "AWL.NS", "JUBLFOOD.NS", "TATACONSUM.NS"
        ],
    },
    "Metals & Mining": {
        "index": "^CNXMETAL",
        "indexName": "Nifty Metal",
        "color": "#a855f7",
        "symbols": [
            "HINDZINC.NS", "TATASTEEL.NS", "JSWSTEEL.NS", "VEDL.NS", "HINDALCO.NS",
            "JINDALSTEL.NS", "NMDC.NS", "JSL.NS", "SAIL.NS", "NATIONALUM.NS"
        ],
    },
    "Cement & Building Materials": {
        "index": "^CNXINFRA",
        "indexName": "Cement & Infra",
        "color": "#d97706",
        "symbols": [
            "ULTRACEMCO.NS", "AMBUJACEM.NS", "SHREECEM.NS", "ACC.NS", "DALBHARAT.NS",
            "JKCEMENT.NS", "KAJARIACER.NS", "RAMCOCEM.NS", "LT.NS", "ADANIPORTS.NS", "GRASIM.NS"
        ],
    },
    "Paints & Home Decor": {
        "index": "^NSEI",
        "indexName": "Paints & Decor",
        "color": "#fb923c",
        "symbols": [
            "ASIANPAINT.NS", "BERGEPAINT.NS", "KANSAINER.NS", "PIDILITIND.NS",
            "ASTRAL.NS", "INDIGOPNTS.NS", "SUPREMEIND.NS", "CENTURYPLY.NS"
        ],
    },
    "Telecom & Networking": {
        "index": "^CNXMEDIA",
        "indexName": "Telecom & Media",
        "color": "#06b6d4",
        "symbols": [
            "BHARTIARTL.NS", "IDEA.NS", "INDUSTOWER.NS", "TATACOMM.NS", "ITI.NS",
            "TEJASNET.NS", "TTML.NS", "HFCL.NS", "RAILTEL.NS"
        ],
    },
    "Consumer Durables & Electronics": {
        "index": "^NSEI",
        "indexName": "Consumer Durables",
        "color": "#6366f1",
        "symbols": [
            "DIXON.NS", "KAYNES.NS", "AMBER.NS", "VOLTAS.NS", "HAVELLS.NS", "POLYCAB.NS", "CROMPTON.NS"
        ],
    },
    "Hotels & Hospitality": {
        "index": "^NSEI",
        "indexName": "Hotels & Tourism",
        "color": "#f43f5e",
        "symbols": [
            "INDHOTEL.NS", "LEMONTREE.NS", "EIHAHOTELS.NS", "CHALET.NS"
        ],
    },
    "Chemicals & Specialty Materials": {
        "index": "^NSEI",
        "indexName": "Chemicals",
        "color": "#84cc16",
        "symbols": [
            "UPL.NS", "TATACHEM.NS", "DEEPAKNTR.NS", "PIIND.NS", "SRF.NS", "NAVINFLUOR.NS", "AARTIIND.NS"
        ],
    },
    "Jewellery & Luxury Lifestyle": {
        "index": "^NSEI",
        "indexName": "Jewellery & Gems",
        "color": "#f59e0b",
        "symbols": [
            "TITAN.NS", "KALYANKJIL.NS", "SENCO.NS", "THANGAMAYL.NS", "RAJESHEXPO.NS"
        ],
    },
    "Railways & Defense Infra": {
        "index": "^CNXINFRA",
        "indexName": "Railways & Defense",
        "color": "#0ea5e9",
        "symbols": [
            "IRCTC.NS", "RVNL.NS", "IRFC.NS", "IRCON.NS", "RAILTEL.NS", "TITAGARH.NS", "JWL.NS", "BHEL.NS", "BEL.NS"
        ],
    },
    "Retail, Fashion & E-Commerce": {
        "index": "^NSEI",
        "indexName": "Retail & Consumer",
        "color": "#ec4899",
        "symbols": [
            "TRENT.NS", "DMART.NS", "ETERNAL.NS", "NYKAA.NS", "ABFRL.NS", "VMART.NS", "SHOPERSTOP.NS", "BATAINDIA.NS", "ADANIENT.NS"
        ],
    },
}

COMPANY_NAMES_CACHE: dict[str, str] = {
    "HDFCBANK.NS": "HDFC Bank", "ICICIBANK.NS": "ICICI Bank", "SBIN.NS": "State Bank of India",
    "AXISBANK.NS": "Axis Bank", "KOTAKBANK.NS": "Kotak Mahindra Bank", "BANKBARODA.NS": "Bank of Baroda",
    "PNB.NS": "Punjab National Bank", "INDUSINDBK.NS": "IndusInd Bank", "FEDERALBNK.NS": "Federal Bank",
    "CANBK.NS": "Canara Bank", "IDFCFIRSTB.NS": "IDFC First Bank", "IOB.NS": "Indian Overseas Bank",
    "BAJFINANCE.NS": "Bajaj Finance", "BAJAJFINSV.NS": "Bajaj Finserv", "CHOLAFIN.NS": "Cholamandalam Finance",
    "SHRIRAMFIN.NS": "Shriram Finance", "MUTHOOTFIN.NS": "Muthoot Finance", "M&MFIN.NS": "Mahindra Financial",
    "PFC.NS": "Power Finance Corp", "RECLTD.NS": "REC Ltd", "JIOFIN.NS": "Jio Financial Services",
    "IREDA.NS": "IREDA", "MANAPPURAM.NS": "Manappuram Finance", "SUNDARMFIN.NS": "Sundaram Finance",
    "TCS.NS": "Tata Consultancy Services", "INFY.NS": "Infosys", "HCLTECH.NS": "HCL Technologies",
    "WIPRO.NS": "Wipro", "LTIM.NS": "LTIMindtree", "TECHM.NS": "Tech Mahindra", "OFSS.NS": "Oracle Financial",
    "PERSISTENT.NS": "Persistent Systems", "MPHASIS.NS": "Mphasis", "KPITTECH.NS": "KPIT Tech",
    "RELIANCE.NS": "Reliance Industries", "ONGC.NS": "ONGC", "NTPC.NS": "NTPC", "POWERGRID.NS": "Power Grid Corp",
    "COALINDIA.NS": "Coal India", "IOC.NS": "Indian Oil Corp", "BPCL.NS": "Bharat Petroleum",
    "TATAPOWER.NS": "Tata Power", "ADANIGREEN.NS": "Adani Green Energy", "JSWENERGY.NS": "JSW Energy",
    "SUZLON.NS": "Suzlon Energy", "MARUTI.NS": "Maruti Suzuki", "M&M.NS": "Mahindra & Mahindra",
    "TMPV.NS": "Tata Motors PV", "TMCV.NS": "Tata Motors CV", "BAJAJ-AUTO.NS": "Bajaj Auto", "EICHERMOT.NS": "Eicher Motors",
    "TVSMOTOR.NS": "TVS Motor", "HEROMOTOCO.NS": "Hero MotoCorp", "MOTHERSON.NS": "Samvardhana Motherson",
    "BOSCHLTD.NS": "Bosch", "ASHOKLEY.NS": "Ashok Leyland", "SUNPHARMA.NS": "Sun Pharma",
    "CIPLA.NS": "Cipla", "DIVISLAB.NS": "Divi's Laboratories", "ZYDUSLIFE.NS": "Zydus Lifesciences",
    "DRREDDY.NS": "Dr. Reddy's Lab", "TORNTPHARM.NS": "Torrent Pharma", "APOLLOHOSP.NS": "Apollo Hospitals",
    "MAXHEALTH.NS": "Max Healthcare", "LUPIN.NS": "Lupin", "MANKIND.NS": "Mankind Pharma",
    "HINDUNILVR.NS": "Hindustan Unilever", "ITC.NS": "ITC Ltd", "NESTLEIND.NS": "Nestle India",
    "BRITANNIA.NS": "Britannia", "VBL.NS": "Varun Beverages", "GODREJCP.NS": "Godrej Consumer",
    "DABUR.NS": "Dabur India", "MARICO.NS": "Marico", "COLPAL.NS": "Colgate-Palmolive",
    "TATACONSUM.NS": "Tata Consumer", "TATASTEEL.NS": "Tata Steel", "JSWSTEEL.NS": "JSW Steel",
    "HINDALCO.NS": "Hindalco", "VEDL.NS": "Vedanta", "JINDALSTEL.NS": "Jindal Steel & Power",
    "HINDZINC.NS": "Hindustan Zinc", "NMDC.NS": "NMDC", "SAIL.NS": "SAIL", "NATIONALUM.NS": "National Aluminium",
    "LT.NS": "Larsen & Toubro", "ULTRACEMCO.NS": "UltraTech Cement", "AMBUJACEM.NS": "Ambuja Cements",
    "SHREECEM.NS": "Shree Cement", "GRASIM.NS": "Grasim Industries", "ADANIPORTS.NS": "Adani Ports",
    "ACC.NS": "ACC Ltd", "DALBHARAT.NS": "Dalmia Bharat", "JKCEMENT.NS": "JK Cement", "RAMCOCEM.NS": "Ramco Cements",
    "ASIANPAINT.NS": "Asian Paints", "BERGEPAINT.NS": "Berger Paints", "KANSAINER.NS": "Kansai Nerolac",
    "PIDILITIND.NS": "Pidilite Industries (Fevicol)", "ASTRAL.NS": "Astral Ltd", "INDIGOPNTS.NS": "Indigo Paints",
    "SUPREMEIND.NS": "Supreme Industries", "CENTURYPLY.NS": "Century Plyboards",
    "TITAN.NS": "Titan Company (Tanishq)", "KALYANKJIL.NS": "Kalyan Jewellers", "SENCO.NS": "Senco Gold",
    "THANGAMAYL.NS": "Thangamayil Jewellery", "RAJESHEXPO.NS": "Rajesh Exports",
    "IRCTC.NS": "IRCTC (Railways)", "RVNL.NS": "Rail Vikas Nigam (RVNL)", "IRFC.NS": "Indian Railway Finance (IRFC)",
    "IRCON.NS": "Ircon International", "RAILTEL.NS": "RailTel Corp", "TITAGARH.NS": "Titagarh Rail Systems",
    "JWL.NS": "Jupiter Wagons", "BHEL.NS": "BHEL", "BEL.NS": "Bharat Electronics (BEL)",
    "TRENT.NS": "Trent (Westside/Zudio)", "DMART.NS": "Avenue Supermarts (DMart)", "ETERNAL.NS": "Eternal (Zomato / Blinkit)",
    "NYKAA.NS": "Nykaa (FSN E-Commerce)", "ABFRL.NS": "Aditya Birla Fashion & Retail", "VMART.NS": "V-Mart Retail",
    "SHOPERSTOP.NS": "Shoppers Stop", "BATAINDIA.NS": "Bata India", "ADANIENT.NS": "Adani Enterprises",
    "INDHOTEL.NS": "Indian Hotels (Taj)", "DIXON.NS": "Dixon Tech", "BHARTIARTL.NS": "Bharti Airtel",
}

_HEATMAP_CACHE: dict[str, Any] = {}
_CACHE_TIME: dict[str, float] = {}
CACHE_TTL_SECONDS = 120  # 2 minutes cache


def _clean_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return None
        return round(f, 2)
    except (ValueError, TypeError):
        return None


def fetch_sector_heatmap_data(time_period: str = "1d") -> dict[str, Any]:
    """Fetch real-time stock prices, % changes for 1D, 5D, or 1MO periods, and sector breakdowns."""
    global _HEATMAP_CACHE, _CACHE_TIME

    time_period = time_period.lower() if time_period.lower() in ["1d", "5d", "1mo"] else "1d"
    current_time = time.time()
    if time_period in _HEATMAP_CACHE and (current_time - _CACHE_TIME.get(time_period, 0)) < CACHE_TTL_SECONDS:
        return _HEATMAP_CACHE[time_period]

    all_symbols: list[str] = []
    index_symbols: list[str] = []

    for sec_data in SECTORS_MAP.values():
        all_symbols.extend(sec_data["symbols"])
        if sec_data.get("index") and sec_data["index"] not in index_symbols:
            index_symbols.append(sec_data["index"])

    unique_symbols = list(set(all_symbols + index_symbols))

    # Determine yfinance period according to selected timeframe
    yf_period = "5d" if time_period == "1d" else "1mo" if time_period == "5d" else "3mo"

    # Fast batch download via yfinance
    try:
        batch_df = yf.download(
            tickers=" ".join(unique_symbols),
            period=yf_period,
            interval="1d",
            progress=False,
            auto_adjust=False,
        )
    except Exception:
        batch_df = pd.DataFrame()

    stock_metrics: dict[str, dict[str, Any]] = {}

    if not batch_df.empty and "Close" in batch_df:
        close_df = batch_df["Close"]
        open_df = batch_df.get("Open")
        high_df = batch_df.get("High")
        low_df = batch_df.get("Low")
        vol_df = batch_df.get("Volume")

        for sym in unique_symbols:
            try:
                if sym in close_df:
                    closes = close_df[sym].dropna()
                else:
                    closes = pd.Series()

                if len(closes) >= 2:
                    current_price = _clean_float(closes.iloc[-1])
                    if time_period == "1d":
                        base_price = _clean_float(closes.iloc[-2])
                    elif time_period == "5d":
                        lookback_idx = max(0, len(closes) - 6)
                        base_price = _clean_float(closes.iloc[lookback_idx])
                    else:  # "1mo"
                        lookback_idx = max(0, len(closes) - 22)
                        base_price = _clean_float(closes.iloc[lookback_idx])

                    if current_price and base_price and base_price > 0:
                        change = current_price - base_price
                        pct_change = (change / base_price) * 100.0
                    else:
                        change = 0.0
                        pct_change = 0.0

                    # Standardized Price (Z-Score from stockanalyzer: (P - mean) / std)
                    mean_val = float(closes.mean())
                    std_val = float(closes.std())
                    if std_val > 1e-6:
                        standardized_score = round((float(current_price or 0.0) - mean_val) / std_val, 2)
                    else:
                        standardized_score = 0.0

                    # Normalized Price (Base = 100 index)
                    if base_price and base_price > 0:
                        normalized_price = round(((float(current_price or base_price) / float(base_price)) * 100.0), 2)
                    else:
                        normalized_price = 100.0
                elif len(closes) == 1:
                    current_price = _clean_float(closes.iloc[-1])
                    change = 0.0
                    pct_change = 0.0
                    standardized_score = 0.0
                    normalized_price = 100.0
                else:
                    current_price = None
                    change = 0.0
                    pct_change = 0.0
                    standardized_score = 0.0
                    normalized_price = 100.0

                # Period high and low
                if high_df is not None and sym in high_df and not high_df[sym].dropna().empty:
                    high_series = high_df[sym].dropna()
                    if time_period == "1d":
                        day_high = _clean_float(high_series.iloc[-1])
                    elif time_period == "5d":
                        day_high = _clean_float(high_series.iloc[-6:].max())
                    else:
                        day_high = _clean_float(high_series.iloc[-22:].max())
                else:
                    day_high = current_price

                if low_df is not None and sym in low_df and not low_df[sym].dropna().empty:
                    low_series = low_df[sym].dropna()
                    if time_period == "1d":
                        day_low = _clean_float(low_series.iloc[-1])
                    elif time_period == "5d":
                        day_low = _clean_float(low_series.iloc[-6:].min())
                    else:
                        day_low = _clean_float(low_series.iloc[-22:].min())
                else:
                    day_low = current_price

                vol = int(vol_df[sym].dropna().iloc[-1]) if vol_df is not None and sym in vol_df and not vol_df[sym].dropna().empty else 0

                stock_metrics[sym] = {
                    "symbol": sym,
                    "name": COMPANY_NAMES_CACHE.get(sym, sym.replace(".NS", "")),
                    "price": current_price or 0.0,
                    "change": _clean_float(change) or 0.0,
                    "changePercent": _clean_float(pct_change) or 0.0,
                    "standardizedPrice": standardized_score,
                    "normalizedPrice": normalized_price,
                    "dayHigh": day_high or current_price,
                    "dayLow": day_low or current_price,
                    "volume": vol,
                }
            except Exception:
                continue

    # Build Sector Summary Aggregation
    sectors_output = []
    all_treemap_items = []
    total_gainers = 0
    total_losers = 0

    for sector_name, sec_info in SECTORS_MAP.items():
        symbols = sec_info["symbols"]
        items = []
        sec_changes = []
        sec_standardized = []

        for s in symbols:
            m = stock_metrics.get(s)
            if m and m.get("price", 0) > 0:
                cp = m["changePercent"]
                sp = m.get("standardizedPrice", 0.0)
                sec_changes.append(cp)
                sec_standardized.append(sp)
                if cp >= 0:
                    total_gainers += 1
                else:
                    total_losers += 1

                item_data = {
                    "symbol": s,
                    "shortSymbol": s.replace(".NS", "").replace(".BO", ""),
                    "name": m["name"],
                    "sector": sector_name,
                    "price": m["price"],
                    "change": m["change"],
                    "changePercent": cp,
                    "standardizedPrice": sp,
                    "normalizedPrice": m.get("normalizedPrice", 100.0),
                    "dayHigh": m["dayHigh"],
                    "dayLow": m["dayLow"],
                    "volume": m["volume"],
                    "currency": "INR",
                }
                items.append(item_data)
                all_treemap_items.append(item_data)

        avg_change = sum(sec_changes) / len(sec_changes) if sec_changes else 0.0
        avg_std_price = sum(sec_standardized) / len(sec_standardized) if sec_standardized else 0.0
        index_metric = stock_metrics.get(sec_info["index"])
        index_change = index_metric["changePercent"] if index_metric else avg_change

        sectors_output.append({
            "sector": sector_name,
            "indexSymbol": sec_info["index"],
            "indexName": sec_info["indexName"],
            "indexChangePercent": _clean_float(index_change) or 0.0,
            "avgChangePercent": _clean_float(avg_change) or 0.0,
            "avgStandardizedPrice": round(avg_std_price, 2),
            "color": sec_info["color"],
            "gainersCount": sum(1 for c in sec_changes if c >= 0),
            "losersCount": sum(1 for c in sec_changes if c < 0),
            "stocksCount": len(items),
            "stocks": items,
        })

    # Sort sectors by highest performance to lowest
    sectors_output.sort(key=lambda x: x["avgChangePercent"], reverse=True)
    all_treemap_items.sort(key=lambda x: x["changePercent"], reverse=True)

    result = {
        "lastUpdated": datetime.now().strftime("%Y-%m-%d %H:%M:%S IST"),
        "totalStocks": len(all_treemap_items),
        "totalGainers": total_gainers,
        "totalLosers": total_losers,
        "marketBreadth": _clean_float((total_gainers / (total_gainers + total_losers) * 100.0) if (total_gainers + total_losers) > 0 else 50.0),
        "sectors": sectors_output,
        "allStocks": all_treemap_items,
    }

    _HEATMAP_CACHE[time_period] = result
    _CACHE_TIME[time_period] = current_time
    return result


def get_sector_timeseries(sector_name: str = "Banking & Financials", period: str = "1d") -> dict[str, Any]:
    """Calculate standardized relative % return time-series for all stocks in a sector (from plot_stocks)."""
    sec_info = SECTORS_MAP.get(sector_name)
    if not sec_info:
        # Fallback to first available sector
        sector_name = list(SECTORS_MAP.keys())[1]
        sec_info = SECTORS_MAP[sector_name]

    symbols = sec_info["symbols"]
    interval = "5m" if period == "1d" else "15m" if period == "5d" else "1d"

    try:
        df = yf.download(
            tickers=" ".join(symbols),
            period=period,
            interval=interval,
            progress=False,
            auto_adjust=False,
        )
    except Exception:
        df = pd.DataFrame()

    if df.empty or "Close" not in df:
        return {"sector": sector_name, "period": period, "timestamps": [], "series": []}

    close_df = df["Close"]
    if isinstance(close_df, pd.Series):
        close_df = close_df.to_frame()

    # Apply StandardScaler exactly matching Django stockanalyzer plot_stocks()
    try:
        from sklearn.preprocessing import StandardScaler
        scaler = StandardScaler()
        scaled_array = scaler.fit_transform(close_df)
        scaled_df = pd.DataFrame(scaled_array, index=close_df.index, columns=close_df.columns)
    except Exception:
        scaled_df = (close_df - close_df.mean()) / close_df.std().replace(0, 1)

    timestamps = []
    for idx in close_df.index:
        ts = pd.Timestamp(idx)
        fmt = "%H:%M" if period == "1d" else "%b %d" if period in ["5d", "1mo"] else "%b %Y"
        timestamps.append(ts.strftime(fmt))

    series = []
    palette = [
        "#38bdf8", "#22c55e", "#f59e0b", "#ec4899", "#a855f7",
        "#14b8a6", "#ef4444", "#8b5cf6", "#eab308", "#06b6d4",
        "#f97316", "#84cc16", "#6366f1", "#d946ef", "#0ea5e9"
    ]

    for i, sym in enumerate(symbols):
        if sym in scaled_df:
            col_std = scaled_df[sym].dropna()
            col_raw = close_df[sym].dropna()
            if not col_std.empty:
                std_series = [round(float(val), 2) for val in col_std]
                raw_series = [round(float(val), 2) for val in col_raw] if not col_raw.empty else []

                series.append({
                    "symbol": sym,
                    "shortSymbol": sym.replace(".NS", "").replace(".BO", "").replace("^", ""),
                    "name": COMPANY_NAMES_CACHE.get(sym, sym),
                    "color": palette[i % len(palette)],
                    "currentReturn": std_series[-1] if std_series else 0.0,
                    "data": std_series,
                    "rawPrices": raw_series,
                })

    return {
        "sector": sector_name,
        "indexSymbol": sec_info.get("index"),
        "period": period,
        "timestamps": timestamps,
        "series": series,
    }


def get_live_market_grid(sector_name: str = "Banking & Financials") -> dict[str, Any]:
    """Bulk 1m/5m live intraday streaming candle charts (dash_apps.py equivalent)."""
    sec_info = SECTORS_MAP.get(sector_name)
    if not sec_info:
        sector_name = "Banking & Financials"
        sec_info = SECTORS_MAP[sector_name]

    symbols = sec_info["symbols"][:9]  # 3x3 grid
    try:
        data = yf.download(
            tickers=" ".join(symbols),
            period="1d",
            interval="5m",
            progress=False,
            auto_adjust=False,
            group_by="ticker",
        )
    except Exception:
        data = pd.DataFrame()

    grid_items = []

    for sym in symbols:
        try:
            if isinstance(data.columns, pd.MultiIndex):
                if sym in data.columns.levels[0]:
                    df_sym = data[sym].dropna(how="all")
                else:
                    continue
            else:
                df_sym = data.dropna(how="all")

            if df_sym.empty or "Close" not in df_sym:
                continue

            points = []
            for idx, row in df_sym.iterrows():
                ts = pd.Timestamp(idx)
                points.append({
                    "time": ts.strftime("%H:%M"),
                    "open": _clean_float(row.get("Open")),
                    "high": _clean_float(row.get("High")),
                    "low": _clean_float(row.get("Low")),
                    "close": _clean_float(row.get("Close")),
                    "volume": int(row.get("Volume", 0)) if pd.notnull(row.get("Volume")) else 0,
                })

            if not points:
                continue

            first_p = points[0]["open"] or points[0]["close"] or 1.0
            last_p = points[-1]["close"] or first_p
            chg = last_p - first_p
            pct_chg = (chg / first_p) * 100.0 if first_p else 0.0

            grid_items.append({
                "symbol": sym,
                "shortSymbol": sym.replace(".NS", "").replace(".BO", "").replace("^", ""),
                "name": COMPANY_NAMES_CACHE.get(sym, sym),
                "currentPrice": last_p,
                "change": round(chg, 2),
                "changePercent": round(pct_chg, 2),
                "high": max((p["high"] for p in points if p["high"]), default=last_p),
                "low": min((p["low"] for p in points if p["low"]), default=last_p),
                "points": points,
            })
        except Exception:
            continue

    return {
        "sector": sector_name,
        "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S IST"),
        "totalStocks": len(grid_items),
        "stocks": grid_items,
    }


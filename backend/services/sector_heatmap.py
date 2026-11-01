"""Sector Heatmap & Comparative Analysis Service for Indian Equities & Global Sectors.

Inspired by and supercharging Django's `combined_sector_view()` and `plot_treemap()`:
- Aggregates real-time price changes, market caps, 52W high/lows, and sector indices.
- Computes sector-level averages, breadth (gainers vs losers), and relative strength.
- In-memory caching with TTL (180s) to keep API responses sub-second fast.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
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
            "OIL.NS", "PETRONET.NS", "GAIL.NS", "COALINDIA.NS", "CASTROLIND.NS"
        ],
    },
    "Power & Renewable": {
        "index": "^CNXENERGY",
        "indexName": "Nifty Energy",
        "color": "#eab308",
        "symbols": [
            "NTPC.NS", "POWERGRID.NS", "TATAPOWER.NS", "ADANIGREEN.NS", "JSWENERGY.NS",
            "NHPC.NS", "TORNTPOWER.NS", "SJVN.NS", "NLCINDIA.NS", "CESC.NS", "SUZLON.NS"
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
            "BHARTIARTL.NS", "IDEA.NS", "INDUSTOWER.NS", "ITI.NS",
            "TEJASNET.NS", "TTML.NS", "HFCL.NS"
        ],
    },
    "Consumer Durables & Electronics": {
        "index": "^NSEI",
        "indexName": "Consumer Durables",
        "color": "#6366f1",
        "symbols": [
            "DIXON.NS", "AMBER.NS", "VOLTAS.NS", "HAVELLS.NS", "POLYCAB.NS", "CROMPTON.NS", "BLUESTARCO.NS"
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
    "Data Centers & AI Cloud Infra": {
        "index": "^CNXIT",
        "indexName": "Data Center & AI Infra",
        "color": "#06b6d4",
        "symbols": [
            "NETWEB.NS", "E2E.NS", "ANANTRAJ.NS", "SCHNEIDER.NS", "KAYNES.NS",
            "CYIENTDLM.NS", "BBOX.NS", "TATACOMM.NS", "AURIONPRO.NS", "TECHNOE.NS", "STLTECH.NS", "DLINKINDIA.NS"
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
    "TRENT.NS": "Trent (Westside/Zudio)", "DMART.NS": "Avenue Supermarts (DMart)", "ETERNAL.NS": "Eternal (ETERNAL / Blinkit)",
    "NYKAA.NS": "Nykaa (FSN E-Commerce)", "ABFRL.NS": "Aditya Birla Fashion & Retail", "VMART.NS": "V-Mart Retail",
    "SHOPERSTOP.NS": "Shoppers Stop", "BATAINDIA.NS": "Bata India", "ADANIENT.NS": "Adani Enterprises",
    "INDHOTEL.NS": "Indian Hotels (Taj)", "DIXON.NS": "Dixon Tech", "BHARTIARTL.NS": "Bharti Airtel",
    "CASTROLIND.NS": "Castrol India", "BLUESTARCO.NS": "Blue Star Ltd",
    "NETWEB.NS": "Netweb Technologies (AI Servers & HPC)",
    "E2E.NS": "E2E Networks (AI Cloud & GPU)",
    "ANANTRAJ.NS": "Anant Raj (Data Centers)",
    "SCHNEIDER.NS": "Schneider Electric (Data Center Power)",
    "KAYNES.NS": "Kaynes Tech (AI Compute & Boards)",
    "CYIENTDLM.NS": "Cyient DLM (Data Center Electronics)",
    "BBOX.NS": "Black Box (Data Center IT & Cabling)",
    "TATACOMM.NS": "Tata Communications (Cloud & Data Centers)",
    "AURIONPRO.NS": "Aurionpro Solutions (Tier-3/4 DC Build)",
    "TECHNOE.NS": "Techno Electric (Hyperscale DC EPC)",
    "STLTECH.NS": "Sterlite Tech (DC Optical Interconnects)",
    "DLINKINDIA.NS": "D-Link India (DC Networking & Switches)",
}

CUSTOM_SECTORS_FILE = Path(__file__).resolve().parent.parent / "data" / "custom_sectors.json"

def _load_custom_sectors() -> dict[str, list[str]]:
    if not CUSTOM_SECTORS_FILE.exists():
        return {}
    try:
        with open(CUSTOM_SECTORS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}

def _save_custom_sectors(data: dict[str, list[str]]) -> None:
    try:
        CUSTOM_SECTORS_FILE.parent.mkdir(parents=True, exist_ok=True)
        with open(CUSTOM_SECTORS_FILE, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
    except Exception as exc:
        print(f"[Warning] Failed to save custom sectors: {exc}")

# Merge persisted custom stocks into SECTORS_MAP on startup
try:
    for _sec, _syms in _load_custom_sectors().items():
        if _sec in SECTORS_MAP:
            for _s in _syms:
                if _s not in SECTORS_MAP[_sec]["symbols"]:
                    SECTORS_MAP[_sec]["symbols"].append(_s)
        else:
            SECTORS_MAP[_sec] = {
                "index": "^NSEI",
                "indexName": _sec,
                "color": "#38bdf8",
                "symbols": _syms,
            }
except Exception as _e:
    print(f"[Warning] Error loading custom sectors: {_e}")

def add_stock_to_sector(symbol: str, sector_name: str, name: Optional[str] = None) -> bool:
    global _HEATMAP_CACHE
    sym = symbol.strip().upper()
    if not sym:
        return False
    if not (sym.endswith(".NS") or sym.endswith(".BO") or sym.startswith("^")):
        sym = f"{sym}.NS"
    
    target_sector = None
    for sec in SECTORS_MAP:
        if sec.lower() == sector_name.lower():
            target_sector = sec
            break
    if not target_sector:
        target_sector = sector_name
        SECTORS_MAP[target_sector] = {
            "index": "^NSEI",
            "indexName": target_sector,
            "color": "#38bdf8",
            "symbols": []
        }
    
    if sym not in SECTORS_MAP[target_sector]["symbols"]:
        SECTORS_MAP[target_sector]["symbols"].append(sym)
    
    if name:
        COMPANY_NAMES_CACHE[sym] = name
    elif sym not in COMPANY_NAMES_CACHE:
        COMPANY_NAMES_CACHE[sym] = sym.replace(".NS", "").replace(".BO", "")
        
    custom = _load_custom_sectors()
    if target_sector not in custom:
        custom[target_sector] = []
    if sym not in custom[target_sector]:
        custom[target_sector].append(sym)
    _save_custom_sectors(custom)
    
    _HEATMAP_CACHE.clear()
    return True

def remove_stock_from_sector(symbol: str, sector_name: Optional[str] = None) -> bool:
    global _HEATMAP_CACHE
    sym = symbol.strip().upper()
    removed = False
    
    for sec, sdata in SECTORS_MAP.items():
        if sector_name and sec.lower() != sector_name.lower():
            continue
        if sym in sdata["symbols"]:
            sdata["symbols"].remove(sym)
            removed = True
            
    custom = _load_custom_sectors()
    for sec in list(custom.keys()):
        if sector_name and sec.lower() != sector_name.lower():
            continue
        if sym in custom[sec]:
            custom[sec].remove(sym)
            if not custom[sec]:
                del custom[sec]
            removed = True
    _save_custom_sectors(custom)
    
    _HEATMAP_CACHE.clear()
    return removed

def reset_custom_sector_stocks() -> bool:
    global _HEATMAP_CACHE
    if CUSTOM_SECTORS_FILE.exists():
        try:
            CUSTOM_SECTORS_FILE.unlink()
        except Exception:
            pass
    _HEATMAP_CACHE.clear()
    return True

_HEATMAP_CACHE: dict[str, Any] = {}
_CACHE_TIME: dict[str, float] = {}
CACHE_TTL_SECONDS = 300  # 5 minutes cache

_PREV_CLOSE_CACHE: dict[str, float] = {}
_PREV_CLOSE_CACHE_DATE: Optional[str] = None


def _get_previous_closes(symbols: list[str]) -> dict[str, float]:
    """Fetch and cache previous trading day close prices across sector symbols."""
    global _PREV_CLOSE_CACHE, _PREV_CLOSE_CACHE_DATE
    today_str = datetime.now().strftime("%Y-%m-%d")

    missing = [s for s in symbols if s not in _PREV_CLOSE_CACHE]
    if _PREV_CLOSE_CACHE_DATE == today_str and not missing:
        return _PREV_CLOSE_CACHE

    symbols_to_fetch = symbols if _PREV_CLOSE_CACHE_DATE != today_str else missing
    if not symbols_to_fetch:
        return _PREV_CLOSE_CACHE

    try:
        daily_df = yf.download(
            tickers=" ".join(symbols_to_fetch),
            period="5d",
            interval="1d",
            progress=False,
            auto_adjust=False,
        )
        if not daily_df.empty and "Close" in daily_df:
            closes_df = daily_df["Close"]
            if _PREV_CLOSE_CACHE_DATE != today_str:
                _PREV_CLOSE_CACHE.clear()
                _PREV_CLOSE_CACHE_DATE = today_str

            for sym in symbols_to_fetch:
                try:
                    if sym in closes_df:
                        sc = closes_df[sym].dropna()
                    else:
                        sc = pd.Series(dtype=float)
                    if len(sc) >= 2:
                        last_date = sc.index[-1].strftime("%Y-%m-%d")
                        if last_date >= today_str:
                            _PREV_CLOSE_CACHE[sym] = float(sc.iloc[-2])
                        else:
                            _PREV_CLOSE_CACHE[sym] = float(sc.iloc[-1])
                    elif len(sc) == 1:
                        _PREV_CLOSE_CACHE[sym] = float(sc.iloc[-1])
                except Exception:
                    pass
    except Exception:
        pass

    return _PREV_CLOSE_CACHE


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


def _build_fallback_heatmap(time_period: str = "1d") -> dict[str, Any]:
    """Provide a reliable fallback sector heatmap payload if network or yfinance fails."""
    sectors_output = []
    all_treemap_items = []
    
    for sector_name, sec_info in SECTORS_MAP.items():
        items = []
        for s in sec_info["symbols"][:6]:
            item_data = {
                "symbol": s,
                "shortSymbol": s.replace(".NS", "").replace(".BO", ""),
                "name": COMPANY_NAMES_CACHE.get(s, s.replace(".NS", "")),
                "sector": sector_name,
                "price": 1000.0,
                "change": 0.0,
                "changePercent": 0.0,
                "openPrice": 1000.0,
                "previousClose": 1000.0,
                "standardizedPrice": 0.0,
                "normalizedPrice": 100.0,
                "dayHigh": 1000.0,
                "dayLow": 1000.0,
                "volume": 0,
                "sparkline": [1000.0],
                "currency": "INR",
            }
            items.append(item_data)
            all_treemap_items.append(item_data)
            
        sectors_output.append({
            "sector": sector_name,
            "indexSymbol": sec_info.get("index", "^NSEI"),
            "indexName": sec_info.get("indexName", sector_name),
            "indexChangePercent": 0.0,
            "avgChangePercent": 0.0,
            "avgStandardizedPrice": 0.0,
            "color": sec_info.get("color", "#38bdf8"),
            "gainersCount": 0,
            "losersCount": 0,
            "stocksCount": len(items),
            "stocks": items,
        })
        
    return {
        "status": "fallback",
        "timePeriod": time_period,
        "asOf": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "totalGainers": 0,
        "totalLosers": 0,
        "marketBreadth": 50.0,
        "sectors": sectors_output,
        "allStocks": all_treemap_items,
    }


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

    # Fast batch download via yfinance (2d/15m captures both previous close and today's stream in ~7s)
    if time_period == "1d":
        yf_period = "2d"
        yf_interval = "15m"
    elif time_period == "5d":
        yf_period = "5d"
        yf_interval = "15m"
    else:  # "1mo"
        yf_period = "1mo"
        yf_interval = "1d"

    try:
        batch_df = yf.download(
            tickers=" ".join(unique_symbols),
            period=yf_period,
            interval=yf_interval,
            progress=False,
            auto_adjust=False,
        )
    except Exception:
        batch_df = pd.DataFrame()

    if batch_df.empty or "Close" not in batch_df:
        if time_period in _HEATMAP_CACHE:
            return _HEATMAP_CACHE[time_period]
        return _build_fallback_heatmap(time_period)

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
                    closes = pd.Series(dtype=float)

                if open_df is not None and sym in open_df and not open_df[sym].dropna().empty:
                    session_open = _clean_float(open_df[sym].dropna().iloc[0])
                else:
                    session_open = _clean_float(closes.iloc[0]) if not closes.empty else None

                sparkline_series = closes
                if time_period == "1d" and len(closes) >= 2:
                    dates = closes.index.strftime("%Y-%m-%d")
                    unique_dates = sorted(list(set(dates)))
                    if len(unique_dates) >= 2:
                        prev_date = unique_dates[-2]
                        today_date = unique_dates[-1]
                        prev_close = _clean_float(closes[dates == prev_date].iloc[-1])
                        today_closes = closes[dates == today_date]
                        current_price = _clean_float(today_closes.iloc[-1]) if not today_closes.empty else _clean_float(closes.iloc[-1])
                        sparkline_series = today_closes
                    else:
                        prev_close = _clean_float(closes.iloc[0])
                        current_price = _clean_float(closes.iloc[-1])
                        sparkline_series = closes

                    base_price = prev_close or current_price
                    if current_price and base_price and base_price > 0:
                        change = current_price - base_price
                        pct_change = (change / base_price) * 100.0
                    else:
                        change = 0.0
                        pct_change = 0.0

                    mean_val = float(closes.mean())
                    std_val = float(closes.std())
                    standardized_score = round((float(current_price or 0.0) - mean_val) / std_val, 2) if std_val > 1e-6 else 0.0
                    normalized_price = round(((float(current_price or base_price) / float(base_price)) * 100.0), 2) if (base_price and base_price > 0) else 100.0
                elif len(closes) >= 2:
                    current_price = _clean_float(closes.iloc[-1])
                    base_price = _clean_float(closes.iloc[0])
                    prev_close = base_price
                    sparkline_series = closes
                    if current_price and base_price and base_price > 0:
                        change = current_price - base_price
                        pct_change = (change / base_price) * 100.0
                    else:
                        change = 0.0
                        pct_change = 0.0

                    mean_val = float(closes.mean())
                    std_val = float(closes.std())
                    standardized_score = round((float(current_price or 0.0) - mean_val) / std_val, 2) if std_val > 1e-6 else 0.0
                    normalized_price = round(((float(current_price or base_price) / float(base_price)) * 100.0), 2) if (base_price and base_price > 0) else 100.0
                elif len(closes) == 1:
                    current_price = _clean_float(closes.iloc[-1])
                    base_price = session_open or current_price
                    prev_close = base_price
                    if current_price and base_price and base_price > 0:
                        change = current_price - base_price
                        pct_change = (change / base_price) * 100.0
                    else:
                        change = 0.0
                        pct_change = 0.0
                    standardized_score = 0.0
                    normalized_price = 100.0
                    sparkline_series = closes
                else:
                    current_price = None
                    prev_close = None
                    change = 0.0
                    pct_change = 0.0
                    standardized_score = 0.0
                    normalized_price = 100.0
                    sparkline_series = closes

                # Period high and low
                if high_df is not None and sym in high_df and not high_df[sym].dropna().empty:
                    day_high = _clean_float(high_df[sym].dropna().max())
                else:
                    day_high = current_price

                if low_df is not None and sym in low_df and not low_df[sym].dropna().empty:
                    day_low = _clean_float(low_df[sym].dropna().min())
                else:
                    day_low = current_price

                vol = int(vol_df[sym].dropna().sum()) if vol_df is not None and sym in vol_df and not vol_df[sym].dropna().empty else 0

                sparkline_pts = [_clean_float(p) for p in sparkline_series.tolist() if _clean_float(p) is not None]
                if not sparkline_pts and current_price:
                    sparkline_pts = [current_price]

                stock_metrics[sym] = {
                    "symbol": sym,
                    "name": COMPANY_NAMES_CACHE.get(sym, sym.replace(".NS", "")),
                    "price": current_price or 0.0,
                    "change": _clean_float(change) or 0.0,
                    "changePercent": _clean_float(pct_change) or 0.0,
                    "openPrice": session_open,
                    "previousClose": _clean_float(prev_close),
                    "standardizedPrice": standardized_score,
                    "normalizedPrice": normalized_price,
                    "dayHigh": day_high or current_price,
                    "dayLow": day_low or current_price,
                    "volume": vol,
                    "sparkline": sparkline_pts,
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
                    "openPrice": m.get("openPrice"),
                    "previousClose": m.get("previousClose"),
                    "standardizedPrice": sp,
                    "normalizedPrice": m.get("normalizedPrice", 100.0),
                    "dayHigh": m["dayHigh"],
                    "dayLow": m["dayLow"],
                    "volume": m["volume"],
                    "sparkline": m.get("sparkline", []),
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

    symbols = list(sec_info["symbols"])
    index_symbol = sec_info.get("index")
    if index_symbol and index_symbol not in symbols:
        symbols = [index_symbol] + symbols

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
        return {"sector": sector_name, "period": period, "timestamps": [], "isoDates": [], "series": []}

    close_df = df["Close"]
    if isinstance(close_df, pd.Series):
        close_df = close_df.to_frame()

    # Timezone conversion and market session filtering matching Django stockanalyzer plot_stocks()
    try:
        if close_df.index.tz is not None:
            close_df.index = close_df.index.tz_convert("Asia/Kolkata")
        else:
            close_df.index = close_df.index.tz_localize("UTC").tz_convert("Asia/Kolkata")
    except Exception:
        pass

    close_df = close_df.ffill().bfill()

    if period == "1d":
        try:
            # Resample 5T and filter 09:15 to 15:30 IST session
            close_df = close_df.resample("5min").ffill()
            close_df = close_df.between_time("09:15", "15:30")
        except Exception:
            pass

    # Apply StandardScaler Z-scores exactly matching Django plot_stocks()
    try:
        from sklearn.preprocessing import StandardScaler
        scaler = StandardScaler()
        scaled_array = scaler.fit_transform(close_df)
        scaled_df = pd.DataFrame(scaled_array, index=close_df.index, columns=close_df.columns)
    except Exception:
        stds = close_df.std(ddof=0).replace(0, 1)
        scaled_df = (close_df - close_df.mean()) / stds

    timestamps = []
    iso_dates = []
    for idx in close_df.index:
        ts = pd.Timestamp(idx)
        fmt = "%H:%M" if period == "1d" else "%b %d" if period in ["5d", "1mo"] else "%b %Y"
        timestamps.append(ts.strftime(fmt))
        iso_dates.append(ts.strftime("%Y-%m-%d %H:%M:%S"))

    series = []
    # Plotly default qualitative color sequence (px.colors.qualitative.Plotly)
    palette = [
        "#636EFA",  # Blue (e.g., ^NSEBANK)
        "#EF553B",  # Red (e.g., HDFCBANK)
        "#00CC96",  # Teal/Green (e.g., ICICIBANK)
        "#AB63FA",  # Purple (e.g., SBIN)
        "#FFA15A",  # Orange (e.g., AXISBANK)
        "#19D3F3",  # Cyan (e.g., KOTAKBANK)
        "#FF6692",  # Pink (e.g., BANKBARODA)
        "#B6E880",  # Lime (e.g., PNB)
        "#FF97FF",  # Lavender/Magenta (e.g., IOB)
        "#FECB52",  # Gold (e.g., INDUSINDBK)
        "#1F77B4",
        "#FF7F0E",
    ]

    prefix = "Bank" if "Bank" in sector_name else sector_name.split()[0]

    for i, sym in enumerate(symbols):
        if sym in scaled_df and sym in close_df:
            col_std = scaled_df[sym].dropna()
            col_raw = close_df[sym].dropna()
            if not col_std.empty and not col_raw.empty:
                std_series = [round(float(val), 2) for val in col_std]
                raw_series = [round(float(val), 2) for val in col_raw]
                
                # Percentage return from first candle
                base_p = float(col_raw.iloc[0]) if float(col_raw.iloc[0]) > 0 else 1.0
                pct_series = [round(((float(p) - base_p) / base_p) * 100.0, 2) for p in col_raw]

                series.append({
                    "symbol": sym,
                    "legendName": f"{prefix} - {sym}",
                    "shortSymbol": sym.replace(".NS", "").replace(".BO", "").replace("^", ""),
                    "name": COMPANY_NAMES_CACHE.get(sym, sym),
                    "color": palette[i % len(palette)],
                    "currentReturn": pct_series[-1] if pct_series else 0.0,
                    "currentPrice": raw_series[-1] if raw_series else 0.0,
                    "data": pct_series,
                    "stdData": std_series,
                    "rawPrices": raw_series,
                })

    return {
        "sector": sector_name,
        "indexSymbol": sec_info.get("index"),
        "period": period,
        "timestamps": timestamps,
        "isoDates": iso_dates,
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
            interval="1m",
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


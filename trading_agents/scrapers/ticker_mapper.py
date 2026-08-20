"""Indian Stock Entity Extraction & Ticker Mapper (NSE/BSE)."""

import re
from typing import Optional

# High-coverage dictionary of Indian listed equities & keywords
INDIAN_STOCK_DIRECTORY: dict[str, dict[str, str]] = {
    # Nifty 50 & Major Midcaps
    "RELIANCE": {"symbol": "RELIANCE.NS", "name": "Reliance Industries", "sector": "Energy"},
    "TCS": {"symbol": "TCS.NS", "name": "Tata Consultancy Services", "sector": "IT Services"},
    "HDFCBANK": {"symbol": "HDFCBANK.NS", "name": "HDFC Bank", "sector": "Banking"},
    "HDFC": {"symbol": "HDFCBANK.NS", "name": "HDFC Bank", "sector": "Banking"},
    "INFOSYS": {"symbol": "INFY.NS", "name": "Infosys", "sector": "IT Services"},
    "INFY": {"symbol": "INFY.NS", "name": "Infosys", "sector": "IT Services"},
    "ICICI": {"symbol": "ICICIBANK.NS", "name": "ICICI Bank", "sector": "Banking"},
    "ICICIBANK": {"symbol": "ICICIBANK.NS", "name": "ICICI Bank", "sector": "Banking"},
    "SBIN": {"symbol": "SBIN.NS", "name": "State Bank of India", "sector": "Banking"},
    "STATE BANK": {"symbol": "SBIN.NS", "name": "State Bank of India", "sector": "Banking"},
    "BHARTI AIRTEL": {"symbol": "BHARTIARTL.NS", "name": "Bharti Airtel", "sector": "Telecom"},
    "AIRTEL": {"symbol": "BHARTIARTL.NS", "name": "Bharti Airtel", "sector": "Telecom"},
    "BHARTIARTL": {"symbol": "BHARTIARTL.NS", "name": "Bharti Airtel", "sector": "Telecom"},
    "ITC": {"symbol": "ITC.NS", "name": "ITC Ltd", "sector": "FMCG"},
    "LARSEN": {"symbol": "LT.NS", "name": "Larsen & Toubro", "sector": "Infrastructure"},
    "L&T": {"symbol": "LT.NS", "name": "Larsen & Toubro", "sector": "Infrastructure"},
    "KOTAK": {"symbol": "KOTAKBANK.NS", "name": "Kotak Mahindra Bank", "sector": "Banking"},
    "AXIS": {"symbol": "AXISBANK.NS", "name": "Axis Bank", "sector": "Banking"},
    "AXISBANK": {"symbol": "AXISBANK.NS", "name": "Axis Bank", "sector": "Banking"},
    "TATA MOTORS": {"symbol": "TMCV.NS", "name": "Tata Motors CV", "sector": "Auto"},
    "TATAMOTORS": {"symbol": "TMCV.NS", "name": "Tata Motors CV", "sector": "Auto"},
    "TMCV": {"symbol": "TMCV.NS", "name": "Tata Motors CV", "sector": "Auto"},
    "TMPV": {"symbol": "TMPV.NS", "name": "Tata Motors PV", "sector": "Auto"},
    "MARUTI": {"symbol": "MARUTI.NS", "name": "Maruti Suzuki", "sector": "Auto"},
    "SUN PHARMA": {"symbol": "SUNPHARMA.NS", "name": "Sun Pharma", "sector": "Pharma"},
    "SUNPHARMA": {"symbol": "SUNPHARMA.NS", "name": "Sun Pharma", "sector": "Pharma"},
    "TITAN": {"symbol": "TITAN.NS", "name": "Titan Company", "sector": "Jewellery & Retail"},
    "BAJAJ FINANCE": {"symbol": "BAJFINANCE.NS", "name": "Bajaj Finance", "sector": "NBFC"},
    "BAJFINANCE": {"symbol": "BAJFINANCE.NS", "name": "Bajaj Finance", "sector": "NBFC"},
    "BAJAJ FINSERV": {"symbol": "BAJAJFINSV.NS", "name": "Bajaj Finserv", "sector": "NBFC"},
    "ADANI ENTERPRISES": {"symbol": "ADANIENT.NS", "name": "Adani Enterprises", "sector": "Conglomerate"},
    "ADANIENT": {"symbol": "ADANIENT.NS", "name": "Adani Enterprises", "sector": "Conglomerate"},
    "ADANI PORTS": {"symbol": "ADANIPORTS.NS", "name": "Adani Ports", "sector": "Infrastructure"},
    "ADANIPORTS": {"symbol": "ADANIPORTS.NS", "name": "Adani Ports", "sector": "Infrastructure"},
    "TATA STEEL": {"symbol": "TATASTEEL.NS", "name": "Tata Steel", "sector": "Metals"},
    "TATASTEEL": {"symbol": "TATASTEEL.NS", "name": "Tata Steel", "sector": "Metals"},
    "JSW STEEL": {"symbol": "JSWSTEEL.NS", "name": "JSW Steel", "sector": "Metals"},
    "JSWSTEEL": {"symbol": "JSWSTEEL.NS", "name": "JSW Steel", "sector": "Metals"},
    "NTPC": {"symbol": "NTPC.NS", "name": "NTPC Ltd", "sector": "Power"},
    "POWER GRID": {"symbol": "POWERGRID.NS", "name": "Power Grid Corp", "sector": "Power"},
    "POWERGRID": {"symbol": "POWERGRID.NS", "name": "Power Grid Corp", "sector": "Power"},
    "COAL INDIA": {"symbol": "COALINDIA.NS", "name": "Coal India", "sector": "Energy"},
    "COALINDIA": {"symbol": "COALINDIA.NS", "name": "Coal India", "sector": "Energy"},
    "HINDALCO": {"symbol": "HINDALCO.NS", "name": "Hindalco Industries", "sector": "Metals"},
    "HINDUSTAN UNILEVER": {"symbol": "HINDUNILVR.NS", "name": "Hindustan Unilever", "sector": "FMCG"},
    "HINDUNILVR": {"symbol": "HINDUNILVR.NS", "name": "Hindustan Unilever", "sector": "FMCG"},
    "HUL": {"symbol": "HINDUNILVR.NS", "name": "Hindustan Unilever", "sector": "FMCG"},
    "ONGC": {"symbol": "ONGC.NS", "name": "ONGC", "sector": "Oil & Gas"},
    "BPCL": {"symbol": "BPCL.NS", "name": "BPCL", "sector": "Oil & Gas"},
    "IOC": {"symbol": "IOC.NS", "name": "Indian Oil Corp", "sector": "Oil & Gas"},
    "ZOMATO": {"symbol": "ZOMATO.NS", "name": "Zomato", "sector": "Consumer Tech"},
    "TRENT": {"symbol": "TRENT.NS", "name": "Trent Ltd", "sector": "Retail"},
    "JIO FINANCIAL": {"symbol": "JIOFIN.NS", "name": "Jio Financial Services", "sector": "NBFC"},
    "JIOFIN": {"symbol": "JIOFIN.NS", "name": "Jio Financial Services", "sector": "NBFC"},
    "IREDA": {"symbol": "IREDA.NS", "name": "IREDA", "sector": "Green Finance"},
    "RVNL": {"symbol": "RVNL.NS", "name": "Rail Vikas Nigam", "sector": "Railways"},
    "IRCTC": {"symbol": "IRCTC.NS", "name": "IRCTC", "sector": "Railways"},
    "IRFC": {"symbol": "IRFC.NS", "name": "IRFC", "sector": "Railways Finance"},
    "SUZLON": {"symbol": "SUZLON.NS", "name": "Suzlon Energy", "sector": "Renewable Power"},
    "BHEL": {"symbol": "BHEL.NS", "name": "Bharat Heavy Electricals", "sector": "Capital Goods"},
    "BEL": {"symbol": "BEL.NS", "name": "Bharat Electronics", "sector": "Defense"},
    "HAL": {"symbol": "HAL.NS", "name": "Hindustan Aeronautics", "sector": "Defense"},
    "MAHINDRA": {"symbol": "M&M.NS", "name": "Mahindra & Mahindra", "sector": "Auto"},
    "M&M": {"symbol": "M&M.NS", "name": "Mahindra & Mahindra", "sector": "Auto"},
    "TATA POWER": {"symbol": "TATAPOWER.NS", "name": "Tata Power", "sector": "Power"},
    "TATAPOWER": {"symbol": "TATAPOWER.NS", "name": "Tata Power", "sector": "Power"},
    "ASIAN PAINTS": {"symbol": "ASIANPAINT.NS", "name": "Asian Paints", "sector": "Paints"},
    "ASIANPAINT": {"symbol": "ASIANPAINT.NS", "name": "Asian Paints", "sector": "Paints"},
    "CIPLA": {"symbol": "CIPLA.NS", "name": "Cipla", "sector": "Pharma"},
    "DR REDDY": {"symbol": "DRREDDY.NS", "name": "Dr Reddy's Labs", "sector": "Pharma"},
    "DRREDDY": {"symbol": "DRREDDY.NS", "name": "Dr Reddy's Labs", "sector": "Pharma"},
    "DIVIS": {"symbol": "DIVISLAB.NS", "name": "Divi's Laboratories", "sector": "Pharma"},
    "DIVISLAB": {"symbol": "DIVISLAB.NS", "name": "Divi's Laboratories", "sector": "Pharma"},
    "CHOLA FINANCE": {"symbol": "CHOLAFIN.NS", "name": "Cholamandalam Investment", "sector": "NBFC"},
    "CHOLAFIN": {"symbol": "CHOLAFIN.NS", "name": "Cholamandalam Investment", "sector": "NBFC"},
    "SHRIRAM FINANCE": {"symbol": "SHRIRAMFIN.NS", "name": "Shriram Finance", "sector": "NBFC"},
    "SHRIRAMFIN": {"symbol": "SHRIRAMFIN.NS", "name": "Shriram Finance", "sector": "NBFC"},
    "ULTRATECH CEMENT": {"symbol": "ULTRACEMCO.NS", "name": "UltraTech Cement", "sector": "Cement"},
    "ULTRACEMCO": {"symbol": "ULTRACEMCO.NS", "name": "UltraTech Cement", "sector": "Cement"},
    "AMBUJA CEMENT": {"symbol": "AMBUJACEM.NS", "name": "Ambuja Cements", "sector": "Cement"},
    "AMBUJACEM": {"symbol": "AMBUJACEM.NS", "name": "Ambuja Cements", "sector": "Cement"},
    "KALYAN JEWELLERS": {"symbol": "KALYANKJIL.NS", "name": "Kalyan Jewellers", "sector": "Jewellery"},
    "KALYANKJIL": {"symbol": "KALYANKJIL.NS", "name": "Kalyan Jewellers", "sector": "Jewellery"},
}


TICKER_NORMALIZER_ALIASES: dict[str, str] = {
    "TATAMOTORS.NS": "TMCV.NS",
    "TATAMOTORS": "TMCV.NS",
}


def normalize_ticker(symbol: str) -> str:
    """Normalize delisted/renamed tickers to current active NSE tickers."""
    sym = symbol.strip().upper()
    return TICKER_NORMALIZER_ALIASES.get(sym, sym)


def extract_indian_stock_entities(text: str) -> list[dict[str, str]]:
    """
    Extract Indian stock symbols and company names from headline/news text.
    Returns a list of unique matched stock dictionaries.
    """
    if not text:
        return []

    text_upper = text.upper()
    matched_symbols = set()
    results = []

    # 1. Match against keywords and company names sorted by longest string first
    sorted_keys = sorted(INDIAN_STOCK_DIRECTORY.keys(), key=len, reverse=True)
    for key in sorted_keys:
        # Match as whole word / token
        pattern = r"\b" + re.escape(key) + r"\b"
        if re.search(pattern, text_upper):
            item = dict(INDIAN_STOCK_DIRECTORY[key])
            item["symbol"] = normalize_ticker(item["symbol"])
            if item["symbol"] not in matched_symbols:
                matched_symbols.add(item["symbol"])
                results.append(item)

    # 2. Check for explicit NSE / BSE ticker patterns (e.g., "NSE: RELIANCE", "RELIANCE.NS")
    ticker_patterns = [
        r"\b([A-Z]{3,12})\.NS\b",
        r"\bNSE:\s*([A-Z]{3,12})\b",
        r"\bBSE:\s*([A-Z0-9]{4,10})\b",
    ]
    for pat in ticker_patterns:
        for match in re.finditer(pat, text_upper):
            raw_sym = match.group(1)
            ns_sym = normalize_ticker(f"{raw_sym}.NS" if not raw_sym.endswith(".NS") else raw_sym)
            if ns_sym not in matched_symbols:
                company_name = INDIAN_STOCK_DIRECTORY.get(raw_sym, {}).get("name", raw_sym)
                sector = INDIAN_STOCK_DIRECTORY.get(raw_sym, {}).get("sector", "Equities")
                matched_symbols.add(ns_sym)
                results.append({
                    "symbol": ns_sym,
                    "name": company_name,
                    "sector": sector,
                })

    return results

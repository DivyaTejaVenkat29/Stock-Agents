"""Indian Stock Entity Extraction & Ticker Mapper (NSE/BSE)."""

import re
from typing import Optional

# High-coverage dictionary of Indian listed equities & keywords
INDIAN_STOCK_DIRECTORY: dict[str, dict[str, str]] = {
    # Nifty 50 & Major Midcaps
    "RELIANCE": {"symbol": "RELIANCE.NS", "name": "Reliance Industries", "sector": "Energy"},
    # Banking & Financial Services Sub-Entities
    "HDFC LIFE INSURANCE": {"symbol": "HDFCLIFE.NS", "name": "HDFC Life Insurance", "sector": "Insurance"},
    "HDFC LIFE": {"symbol": "HDFCLIFE.NS", "name": "HDFC Life Insurance", "sector": "Insurance"},
    "HDFCLIFE": {"symbol": "HDFCLIFE.NS", "name": "HDFC Life Insurance", "sector": "Insurance"},
    "HDFC AMC": {"symbol": "HDFCAMC.NS", "name": "HDFC Asset Management", "sector": "Asset Management"},
    "HDFCAMC": {"symbol": "HDFCAMC.NS", "name": "HDFC Asset Management", "sector": "Asset Management"},
    "HDFC BANK": {"symbol": "HDFCBANK.NS", "name": "HDFC Bank", "sector": "Banking"},
    "HDFCBANK": {"symbol": "HDFCBANK.NS", "name": "HDFC Bank", "sector": "Banking"},

    "ICICI PRUDENTIAL LIFE": {"symbol": "ICICIPRULI.NS", "name": "ICICI Prudential Life", "sector": "Insurance"},
    "ICICI PRUDENTIAL": {"symbol": "ICICIPRULI.NS", "name": "ICICI Prudential Life", "sector": "Insurance"},
    "ICICI PRU LIFE": {"symbol": "ICICIPRULI.NS", "name": "ICICI Prudential Life", "sector": "Insurance"},
    "ICICI PRU": {"symbol": "ICICIPRULI.NS", "name": "ICICI Prudential Life", "sector": "Insurance"},
    "ICICIPRULI": {"symbol": "ICICIPRULI.NS", "name": "ICICI Prudential Life", "sector": "Insurance"},
    "ICICI LOMBARD": {"symbol": "ICICIGI.NS", "name": "ICICI Lombard General Insurance", "sector": "Insurance"},
    "ICICIGI": {"symbol": "ICICIGI.NS", "name": "ICICI Lombard General Insurance", "sector": "Insurance"},
    "ICICI BANK": {"symbol": "ICICIBANK.NS", "name": "ICICI Bank", "sector": "Banking"},
    "ICICIBANK": {"symbol": "ICICIBANK.NS", "name": "ICICI Bank", "sector": "Banking"},

    # Commodities & Exchanges
    "MULTI COMMODITY EXCHANGE": {"symbol": "MCX.NS", "name": "Multi Commodity Exchange", "sector": "Financial Services"},
    "MCX": {"symbol": "MCX.NS", "name": "Multi Commodity Exchange", "sector": "Financial Services"},
    "BSE LIMITED": {"symbol": "BSE.NS", "name": "BSE Limited", "sector": "Capital Markets"},
    "BSE LTD": {"symbol": "BSE.NS", "name": "BSE Limited", "sector": "Capital Markets"},
    "BSE": {"symbol": "BSE.NS", "name": "BSE Limited", "sector": "Capital Markets"},
    "CDSL": {"symbol": "CDSL.NS", "name": "Central Depository Services", "sector": "Capital Markets"},
    "CENTRAL DEPOSITORY SERVICES": {"symbol": "CDSL.NS", "name": "Central Depository Services", "sector": "Capital Markets"},
    "ANGEL ONE": {"symbol": "ANGELONE.NS", "name": "Angel One", "sector": "Capital Markets"},
    "ANGELONE": {"symbol": "ANGELONE.NS", "name": "Angel One", "sector": "Capital Markets"},
    "NIPPON LIFE": {"symbol": "NAM-INDIA.NS", "name": "Nippon Life India AMC", "sector": "Asset Management"},
    "NIPPON LIFE AMC": {"symbol": "NAM-INDIA.NS", "name": "Nippon Life India AMC", "sector": "Asset Management"},

    # Domestic Fiscal, Tax & Macro Regulatory Policy Mappings (Dalal Street Drivers)
    "LTCG": {"symbol": "BSE.NS", "name": "BSE Limited (LTCG Relief Proxy)", "sector": "Capital Markets"},
    "LONG TERM CAPITAL GAINS": {"symbol": "BSE.NS", "name": "BSE Limited (LTCG Relief Proxy)", "sector": "Capital Markets"},
    "STT": {"symbol": "BSE.NS", "name": "BSE Limited (STT Relief Proxy)", "sector": "Capital Markets"},
    "SECURITIES TRANSACTION TAX": {"symbol": "BSE.NS", "name": "BSE Limited (STT Relief Proxy)", "sector": "Capital Markets"},
    "CAPITAL GAINS TAX": {"symbol": "CDSL.NS", "name": "CDSL (Tax Policy Proxy)", "sector": "Capital Markets"},
    "FINANCE MINISTER": {"symbol": "NIFTYBEES.NS", "name": "Nifty 50 ETF (FinMin Policy Proxy)", "sector": "Index Benchmark"},
    "NIRMALA SITHARAMAN": {"symbol": "NIFTYBEES.NS", "name": "Nifty 50 ETF (FinMin Policy Proxy)", "sector": "Index Benchmark"},
    "FM SAYS": {"symbol": "NIFTYBEES.NS", "name": "Nifty 50 ETF (FinMin Policy Proxy)", "sector": "Index Benchmark"},
    "FM SITHARAMAN": {"symbol": "NIFTYBEES.NS", "name": "Nifty 50 ETF (FinMin Policy Proxy)", "sector": "Index Benchmark"},
    "MINISTRY OF FINANCE": {"symbol": "NIFTYBEES.NS", "name": "Nifty 50 ETF (FinMin Policy Proxy)", "sector": "Index Benchmark"},
    "GST COUNCIL": {"symbol": "NIFTYBEES.NS", "name": "Nifty 50 ETF (GST Policy Proxy)", "sector": "Index Benchmark"},
    "GST RATE": {"symbol": "NIFTYBEES.NS", "name": "Nifty 50 ETF (GST Policy Proxy)", "sector": "Index Benchmark"},
    "UNION BUDGET": {"symbol": "NIFTYBEES.NS", "name": "Nifty 50 ETF (Budget Policy Proxy)", "sector": "Index Benchmark"},
    "BUDGET PREPARATIONS": {"symbol": "NIFTYBEES.NS", "name": "Nifty 50 ETF (Budget Policy Proxy)", "sector": "Index Benchmark"},
    "REPO RATE": {"symbol": "BANKBEES.NS", "name": "Bank Nifty ETF (Monetary Policy Proxy)", "sector": "Banking Index"},
    "MONETARY POLICY": {"symbol": "BANKBEES.NS", "name": "Bank Nifty ETF (RBI Policy Proxy)", "sector": "Banking Index"},
    "RBI MPC": {"symbol": "BANKBEES.NS", "name": "Bank Nifty ETF (RBI Policy Proxy)", "sector": "Banking Index"},
    "RBI POLICY": {"symbol": "BANKBEES.NS", "name": "Bank Nifty ETF (RBI Policy Proxy)", "sector": "Banking Index"},

    "SBI LIFE INSURANCE": {"symbol": "SBILIFE.NS", "name": "SBI Life Insurance", "sector": "Insurance"},
    "SBI LIFE": {"symbol": "SBILIFE.NS", "name": "SBI Life Insurance", "sector": "Insurance"},
    "SBILIFE": {"symbol": "SBILIFE.NS", "name": "SBI Life Insurance", "sector": "Insurance"},
    "SBI CARDS": {"symbol": "SBICARD.NS", "name": "SBI Cards", "sector": "Financial Services"},
    "SBI CARD": {"symbol": "SBICARD.NS", "name": "SBI Cards", "sector": "Financial Services"},
    "SBICARD": {"symbol": "SBICARD.NS", "name": "SBI Cards", "sector": "Financial Services"},
    "STATE BANK OF INDIA": {"symbol": "SBIN.NS", "name": "State Bank of India", "sector": "Banking"},
    "STATE BANK": {"symbol": "SBIN.NS", "name": "State Bank of India", "sector": "Banking"},
    "SBIN": {"symbol": "SBIN.NS", "name": "State Bank of India", "sector": "Banking"},

    # Tech & IT Services
    "TECH MAHINDRA": {"symbol": "TECHM.NS", "name": "Tech Mahindra", "sector": "IT Services"},
    "TECHM": {"symbol": "TECHM.NS", "name": "Tech Mahindra", "sector": "IT Services"},
    "LTIMINDTREE": {"symbol": "LTIM.NS", "name": "LTIMindtree", "sector": "IT Services"},
    "LTIM": {"symbol": "LTIM.NS", "name": "LTIMindtree", "sector": "IT Services"},
    "L&T TECHNOLOGY SERVICES": {"symbol": "LTTS.NS", "name": "L&T Technology Services", "sector": "IT Services"},
    "LTTS": {"symbol": "LTTS.NS", "name": "L&T Technology Services", "sector": "IT Services"},
    "TCS": {"symbol": "TCS.NS", "name": "Tata Consultancy Services", "sector": "IT Services"},
    "TATA CONSULTANCY": {"symbol": "TCS.NS", "name": "Tata Consultancy Services", "sector": "IT Services"},
    "INFOSYS": {"symbol": "INFY.NS", "name": "Infosys", "sector": "IT Services"},
    "INFY": {"symbol": "INFY.NS", "name": "Infosys", "sector": "IT Services"},
    "WIPRO": {"symbol": "WIPRO.NS", "name": "Wipro", "sector": "IT Services"},
    "HCLTECH": {"symbol": "HCLTECH.NS", "name": "HCL Technologies", "sector": "IT Services"},
    "HCL TECH": {"symbol": "HCLTECH.NS", "name": "HCL Technologies", "sector": "IT Services"},
    "SRIT INDIA": {"symbol": "SRIT.NS", "name": "SRIT India", "sector": "IT Services"},
    "SRIT INDIA LIMITED": {"symbol": "SRIT.NS", "name": "SRIT India", "sector": "IT Services"},
    "SRITIND": {"symbol": "SRIT.NS", "name": "SRIT India", "sector": "IT Services"},
    "SRIT": {"symbol": "SRIT.NS", "name": "SRIT India", "sector": "IT Services"},

    # Tata Group Distinct Companies
    "TATA MOTORS PASSENGER VEHICLES": {"symbol": "TMPV.NS", "name": "Tata Motors Passenger Vehicles", "sector": "Auto"},
    "TATA MOTORS PASSENGER": {"symbol": "TMPV.NS", "name": "Tata Motors Passenger Vehicles", "sector": "Auto"},
    "TATA PASSENGER VEHICLES": {"symbol": "TMPV.NS", "name": "Tata Motors Passenger Vehicles", "sector": "Auto"},
    "TATA MOTORS PV": {"symbol": "TMPV.NS", "name": "Tata Motors Passenger Vehicles", "sector": "Auto"},
    "TATA MOTORS CARS": {"symbol": "TMPV.NS", "name": "Tata Motors Passenger Vehicles", "sector": "Auto"},
    "TATA MOTORS EV": {"symbol": "TMPV.NS", "name": "Tata Motors Passenger Vehicles", "sector": "Auto"},
    "TMPV": {"symbol": "TMPV.NS", "name": "Tata Motors Passenger Vehicles", "sector": "Auto"},
    "TATA MOTORS CV": {"symbol": "TMCV.NS", "name": "Tata Motors Commercial Vehicles", "sector": "Auto"},
    "TATA MOTORS COMMERCIAL": {"symbol": "TMCV.NS", "name": "Tata Motors Commercial Vehicles", "sector": "Auto"},
    "TATA COMMERCIAL VEHICLES": {"symbol": "TMCV.NS", "name": "Tata Motors Commercial Vehicles", "sector": "Auto"},
    "TATA TRUCKS": {"symbol": "TMCV.NS", "name": "Tata Motors Commercial Vehicles", "sector": "Auto"},
    "TMCV": {"symbol": "TMCV.NS", "name": "Tata Motors Commercial Vehicles", "sector": "Auto"},
    "TATA MOTORS": {"symbol": "TMPV.NS", "name": "Tata Motors", "sector": "Auto"},
    "TATAMOTORS": {"symbol": "TMPV.NS", "name": "Tata Motors", "sector": "Auto"},
    "TATA CONSUMER PRODUCTS": {"symbol": "TATACONSUM.NS", "name": "Tata Consumer Products", "sector": "FMCG"},
    "TATA CONSUMER": {"symbol": "TATACONSUM.NS", "name": "Tata Consumer Products", "sector": "FMCG"},
    "TATACONSUM": {"symbol": "TATACONSUM.NS", "name": "Tata Consumer Products", "sector": "FMCG"},
    "TATA COMMUNICATIONS": {"symbol": "TATACOMM.NS", "name": "Tata Communications", "sector": "Telecom"},
    "TATA COMM": {"symbol": "TATACOMM.NS", "name": "Tata Communications", "sector": "Telecom"},
    "TATACOMM": {"symbol": "TATACOMM.NS", "name": "Tata Communications", "sector": "Telecom"},
    "TATA ELXSI": {"symbol": "TATAELXSI.NS", "name": "Tata Elxsi", "sector": "IT Services"},
    "TATAELXSI": {"symbol": "TATAELXSI.NS", "name": "Tata Elxsi", "sector": "IT Services"},
    "TATA POWER": {"symbol": "TATAPOWER.NS", "name": "Tata Power", "sector": "Power"},
    "TATAPOWER": {"symbol": "TATAPOWER.NS", "name": "Tata Power", "sector": "Power"},
    "TATA STEEL": {"symbol": "TATASTEEL.NS", "name": "Tata Steel", "sector": "Metals"},
    "TATASTEEL": {"symbol": "TATASTEEL.NS", "name": "Tata Steel", "sector": "Metals"},
    "VOLTAS": {"symbol": "VOLTAS.NS", "name": "Voltas Ltd", "sector": "Consumer Durables"},
    "TITAN": {"symbol": "TITAN.NS", "name": "Titan Company", "sector": "Jewellery & Retail"},
    "TRENT": {"symbol": "TRENT.NS", "name": "Trent Ltd", "sector": "Retail"},

    # Bajaj Group
    "BAJAJ FINSERV": {"symbol": "BAJAJFINSV.NS", "name": "Bajaj Finserv", "sector": "NBFC"},
    "BAJAJFINSV": {"symbol": "BAJAJFINSV.NS", "name": "Bajaj Finserv", "sector": "NBFC"},
    "BAJAJ FINANCE": {"symbol": "BAJFINANCE.NS", "name": "Bajaj Finance", "sector": "NBFC"},
    "BAJFINANCE": {"symbol": "BAJFINANCE.NS", "name": "Bajaj Finance", "sector": "NBFC"},
    "BAJAJ AUTO": {"symbol": "BAJAJ-AUTO.NS", "name": "Bajaj Auto", "sector": "Auto"},
    "BAJAJ-AUTO": {"symbol": "BAJAJ-AUTO.NS", "name": "Bajaj Auto", "sector": "Auto"},
    "BAJAJ HOLDINGS": {"symbol": "BAJAJHLDNG.NS", "name": "Bajaj Holdings", "sector": "Holding Company"},

    # Adani Group
    "ADANI ENTERPRISES": {"symbol": "ADANIENT.NS", "name": "Adani Enterprises", "sector": "Conglomerate"},
    "ADANIENT": {"symbol": "ADANIENT.NS", "name": "Adani Enterprises", "sector": "Conglomerate"},
    "ADANI PORTS": {"symbol": "ADANIPORTS.NS", "name": "Adani Ports", "sector": "Infrastructure"},
    "ADANIPORTS": {"symbol": "ADANIPORTS.NS", "name": "Adani Ports", "sector": "Infrastructure"},
    "ADANI GREEN": {"symbol": "ADANIGREEN.NS", "name": "Adani Green Energy", "sector": "Renewable Energy"},
    "ADANIGREEN": {"symbol": "ADANIGREEN.NS", "name": "Adani Green Energy", "sector": "Renewable Energy"},
    "ADANI POWER": {"symbol": "ADANIPOWER.NS", "name": "Adani Power", "sector": "Power"},
    "ADANIPOWER": {"symbol": "ADANIPOWER.NS", "name": "Adani Power", "sector": "Power"},
    "ADANI TOTAL GAS": {"symbol": "ATGL.NS", "name": "Adani Total Gas", "sector": "Gas Utility"},
    "ADANI WILMAR": {"symbol": "AWL.NS", "name": "Adani Wilmar", "sector": "FMCG"},

    # JSW Group
    "JSW ENERGY": {"symbol": "JSWENERGY.NS", "name": "JSW Energy", "sector": "Power"},
    "JSWENERGY": {"symbol": "JSWENERGY.NS", "name": "JSW Energy", "sector": "Power"},
    "JSW INFRA": {"symbol": "JSWINFRA.NS", "name": "JSW Infrastructure", "sector": "Infrastructure"},
    "JSWINFRA": {"symbol": "JSWINFRA.NS", "name": "JSW Infrastructure", "sector": "Infrastructure"},
    "JSW STEEL": {"symbol": "JSWSTEEL.NS", "name": "JSW Steel", "sector": "Metals"},
    "JSWSTEEL": {"symbol": "JSWSTEEL.NS", "name": "JSW Steel", "sector": "Metals"},

    # Infrastructure & Capital Goods
    "LARSEN & TOUBRO": {"symbol": "LT.NS", "name": "Larsen & Toubro", "sector": "Infrastructure"},
    "LARSEN": {"symbol": "LT.NS", "name": "Larsen & Toubro", "sector": "Infrastructure"},
    "L&T": {"symbol": "LT.NS", "name": "Larsen & Toubro", "sector": "Infrastructure"},
    "NTPC": {"symbol": "NTPC.NS", "name": "NTPC Ltd", "sector": "Power"},
    "POWER GRID": {"symbol": "POWERGRID.NS", "name": "Power Grid Corp", "sector": "Power"},
    "POWERGRID": {"symbol": "POWERGRID.NS", "name": "Power Grid Corp", "sector": "Power"},
    "COAL INDIA": {"symbol": "COALINDIA.NS", "name": "Coal India", "sector": "Energy"},
    "COALINDIA": {"symbol": "COALINDIA.NS", "name": "Coal India", "sector": "Energy"},
    "HINDALCO": {"symbol": "HINDALCO.NS", "name": "Hindalco Industries", "sector": "Metals"},
    "HINDUSTAN UNILEVER": {"symbol": "HINDUNILVR.NS", "name": "Hindustan Unilever", "sector": "FMCG"},
    "HINDUNILVR": {"symbol": "HINDUNILVR.NS", "name": "Hindustan Unilever", "sector": "FMCG"},
    "ONGC": {"symbol": "ONGC.NS", "name": "ONGC", "sector": "Oil & Gas"},
    "OIL INDIA": {"symbol": "OIL.NS", "name": "Oil India Ltd", "sector": "Oil & Gas"},
    "OIL": {"symbol": "OIL.NS", "name": "Oil India Ltd", "sector": "Oil & Gas"},
    "GAIL": {"symbol": "GAIL.NS", "name": "GAIL India", "sector": "Gas Utility"},
    "BPCL": {"symbol": "BPCL.NS", "name": "BPCL", "sector": "Oil & Gas"},
    "IOC": {"symbol": "IOC.NS", "name": "Indian Oil Corp", "sector": "Oil & Gas"},
    "ETERNAL": {"symbol": "ETERNAL.NS", "name": "Eternal Ltd (ETERNAL/Blinkit)", "sector": "Consumer Tech"},
    "ETERNAL": {"symbol": "ETERNAL.NS", "name": "Eternal Ltd (ETERNAL/Blinkit)", "sector": "Consumer Tech"},
    "BLINKIT": {"symbol": "ETERNAL.NS", "name": "Eternal Ltd (ETERNAL/Blinkit)", "sector": "Consumer Tech"},
    "HYPERPURE": {"symbol": "ETERNAL.NS", "name": "Eternal Ltd (ETERNAL/Blinkit)", "sector": "Consumer Tech"},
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
    "TATAMOTORS.NS": "TMPV.NS",
    "TATAMOTORS": "TMPV.NS",
    "ETERNAL.NS": "ETERNAL.NS",
    "ETERNAL": "ETERNAL.NS",
}


def normalize_ticker(symbol: str) -> str:
    """Normalize delisted/renamed tickers to current active NSE tickers."""
    sym = symbol.strip().upper()
    return TICKER_NORMALIZER_ALIASES.get(sym, sym)


ANALYST_SOURCE_MASKS: list[str] = [
    r"\b(?:PANKAJ PANDEY OF\s+)?ICICI SECURITIES\b",
    r"\bHDFC SECURITIES\b",
    r"\bKOTAK SECURITIES\b",
    r"\bAXIS SECURITIES\b",
    r"\bMOTILAL OSWAL(?:\s+FINANCIAL SERVICES)?\b",
    r"\bANTIQUE(?:\s+STOCK BROKING|\s+CAPITAL)?\b",
    r"\bNOMURA\b",
    r"\bJEFFERIES\b",
    r"\bMORGAN STANLEY\b",
    r"\bGOLDMAN SACHS\b",
    r"\bBERNSTEIN\b",
    r"\bMACQUARIE\b",
    r"\bCLSA\b",
    r"\bNUVAMA\b",
    r"\bEMKAY\b",
    r"\bJM FINANCIAL\b",
    r"\bPRABHUDAS LILLADHER\b",
    r"\bGEOJIT\b",
    r"\bSHAREKHAN\b",
]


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

    # 1. Mask out analyst source / brokerage houses so they are not mistaken for target equities
    working_text = text_upper
    for mask_pat in ANALYST_SOURCE_MASKS:
        working_text = re.sub(mask_pat, lambda m: " " * len(m.group(0)), working_text)

    # 2. Match against keywords and company names sorted by longest string first
    sorted_keys = sorted(INDIAN_STOCK_DIRECTORY.keys(), key=len, reverse=True)
    for key in sorted_keys:
        # Match as whole word / token
        pattern = r"\b" + re.escape(key) + r"\b"
        if re.search(pattern, working_text):
            item = dict(INDIAN_STOCK_DIRECTORY[key])
            item["symbol"] = normalize_ticker(item["symbol"])
            if item["symbol"] not in matched_symbols:
                matched_symbols.add(item["symbol"])
                results.append(item)
            # Mask out the matched portion so shorter substring aliases do not match again
            working_text = re.sub(pattern, " " * len(key), working_text)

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


def map_headline_to_ticker(text: str) -> Optional[str]:
    """Extract primary NSE ticker string from headline or return None."""
    entities = extract_indian_stock_entities(text)
    if entities:
        return entities[0]["symbol"].replace(".NS", "").replace(".BO", "").strip()
    return None


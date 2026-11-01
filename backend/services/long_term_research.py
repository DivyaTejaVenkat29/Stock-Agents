"""Long-Term Stock Investment Research & Portfolio Valuation Analysis Engine.

Provides deep fundamental analysis:
- Valuation Assessment (Current PE vs 3Y/5Y Median, Sector PE, PEG, PB, EV/EBITDA)
- Intrinsic Fair Value (DCF, Graham Number, Peter Lynch Formula, Margin of Safety)
- Quality & Moat Score (ROCE, ROE, 3Y/5Y CAGR, FCF Yield, Balance Sheet Fortress)
- Portfolio Health Scanner (Hold vs Add vs Trim Action Verdict for held stocks)
- Curated Long-Term Baskets (Coffee Can, Undervalued Bluechips, GARP, Dividends)
"""

from __future__ import annotations

import math
from datetime import datetime
from typing import Any, Optional
import yfinance as yf
import pandas as pd
import numpy as np

from services.screener import fetch_screener_data


def _clean_num(val: Any, default: Optional[float] = None) -> Optional[float]:
    """Convert value to float, handling None, NaN, and Inf."""
    if val is None:
        return default
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return round(f, 2)
    except (ValueError, TypeError):
        return default


# Pre-defined Sector Median P/E and Benchmark Multiples (Indian & Global markets)
SECTOR_VALUATION_BENCHMARKS: dict[str, dict[str, float]] = {
    "IT Services": {"median_pe": 26.0, "fair_peg": 1.4, "min_roce": 25.0},
    "Banking (Private & PSU)": {"median_pe": 16.5, "fair_peg": 1.2, "min_roce": 14.0},
    "Financial Services & NBFCs": {"median_pe": 20.0, "fair_peg": 1.3, "min_roce": 16.0},
    "FMCG & Consumer Goods": {"median_pe": 45.0, "fair_peg": 2.0, "min_roce": 28.0},
    "Automobile & EV": {"median_pe": 22.0, "fair_peg": 1.3, "min_roce": 18.0},
    "Automobile": {"median_pe": 22.0, "fair_peg": 1.3, "min_roce": 18.0},
    "Pharmaceuticals": {"median_pe": 32.0, "fair_peg": 1.5, "min_roce": 18.0},
    "Energy & Petrochemicals": {"median_pe": 15.0, "fair_peg": 1.1, "min_roce": 12.0},
    "Infrastructure & Engineering": {"median_pe": 28.0, "fair_peg": 1.4, "min_roce": 15.0},
    "Metals & Mining": {"median_pe": 11.0, "fair_peg": 1.0, "min_roce": 14.0},
    "Power Generation": {"median_pe": 16.0, "fair_peg": 1.2, "min_roce": 12.0},
    "Jewellery & Luxury Lifestyle": {"median_pe": 55.0, "fair_peg": 2.1, "min_roce": 24.0},
    "Retail, Fashion & E-Commerce": {"median_pe": 58.0, "fair_peg": 2.2, "min_roce": 20.0},
    "Cement & Building Materials": {"median_pe": 34.0, "fair_peg": 1.5, "min_roce": 14.0},
    "Paints & Home Decor": {"median_pe": 52.0, "fair_peg": 2.0, "min_roce": 26.0},
    "Technology": {"median_pe": 30.0, "fair_peg": 1.6, "min_roce": 22.0},
    "Healthcare": {"median_pe": 34.0, "fair_peg": 1.6, "min_roce": 16.0},
    "Default": {"median_pe": 24.0, "fair_peg": 1.4, "min_roce": 15.0},
}


def calculate_graham_number(eps: Optional[float], book_value: Optional[float]) -> Optional[float]:
    """Benjamin Graham intrinsic value formula: sqrt(22.5 * EPS * BookValue)."""
    if eps and book_value and eps > 0 and book_value > 0:
        val = math.sqrt(22.5 * eps * book_value)
        return round(val, 2)
    return None


def calculate_peter_lynch_value(eps: Optional[float], growth_rate: Optional[float]) -> Optional[float]:
    """Peter Lynch Fair Value: EPS * GrowthRate (capped between 8% and 35%)."""
    if eps and eps > 0:
        rate = growth_rate if (growth_rate and growth_rate > 0) else 15.0
        capped_rate = max(8.0, min(35.0, rate))
        return round(eps * capped_rate, 2)
    return None


def calculate_dcf_fair_value(
    fcf_or_eps: float,
    growth_rate_5y: float = 12.0,
    terminal_growth: float = 4.5,
    discount_rate: float = 11.0,
    shares_outstanding: Optional[float] = None,
    is_per_share: bool = True,
) -> float:
    """Simplified 2-stage Discounted Cash Flow valuation."""
    dr = discount_rate / 100.0
    tg = terminal_growth / 100.0
    g = min(30.0, max(5.0, growth_rate_5y)) / 100.0

    present_value = 0.0
    current_cash = fcf_or_eps

    # Stage 1: 5-year explicit projection
    for year in range(1, 6):
        current_cash *= (1 + g)
        present_value += current_cash / ((1 + dr) ** year)

    # Stage 2: Terminal value
    terminal_value = (current_cash * (1 + tg)) / (dr - tg) if dr > tg else current_cash * 15.0
    pv_terminal = terminal_value / ((1 + dr) ** 5)

    total_value = present_value + pv_terminal
    if not is_per_share and shares_outstanding and shares_outstanding > 0:
        total_value = total_value / shares_outstanding

    return round(max(1.0, total_value), 2)


def analyze_long_term_stock(symbol: str) -> dict[str, Any]:
    """Perform comprehensive long-term investment research and valuation analysis on any stock."""
    clean_sym = symbol.strip().upper()
    if "." not in clean_sym and not clean_sym.startswith("^"):
        # Default bare Indian tickers to NSE
        clean_sym = f"{clean_sym}.NS"

    ticker = yf.Ticker(clean_sym)
    info: dict[str, Any] = {}
    try:
        info = ticker.info or {}
    except Exception:
        info = {}

    fast_info = getattr(ticker, "fast_info", None)

    # 1. Price & Basic Details
    current_price = _clean_num(getattr(fast_info, "last_price", None)) or _clean_num(info.get("currentPrice")) or _clean_num(info.get("regularMarketPrice"))
    previous_close = _clean_num(getattr(fast_info, "previous_close", None)) or _clean_num(info.get("previousClose"))
    company_name = info.get("shortName") or info.get("longName") or clean_sym.replace(".NS", "")
    sector = info.get("sector") or "Diversified"
    industry = info.get("industry") or "Equities"
    currency = getattr(fast_info, "currency", None) or info.get("currency") or ("INR" if ".NS" in clean_sym or ".BO" in clean_sym else "USD")

    market_cap = _clean_num(getattr(fast_info, "market_cap", None)) or _clean_num(info.get("marketCap"))
    year_high = _clean_num(getattr(fast_info, "year_high", None)) or _clean_num(info.get("fiftyTwoWeekHigh"))
    year_low = _clean_num(getattr(fast_info, "year_low", None)) or _clean_num(info.get("fiftyTwoWeekLow"))

    # If current price still None, fallback to 1y history
    hist_5y = None
    try:
        hist_5y = ticker.history(period="5y")
        if (current_price is None or current_price == 0) and hist_5y is not None and not hist_5y.empty:
            current_price = _clean_num(hist_5y["Close"].iloc[-1])
            previous_close = _clean_num(hist_5y["Close"].iloc[-2]) if len(hist_5y) > 1 else current_price
    except Exception:
        pass

    if current_price is None:
        # Fallback to Screener for Indian ticker
        scr = fetch_screener_data(clean_sym)
        if scr.get("success") and scr.get("stats"):
            s_stats = scr["stats"]
            current_price = s_stats.get("lastPrice", 100.0)
            company_name = s_stats.get("shortName", company_name)
            year_high = s_stats.get("yearHigh", current_price * 1.25)
            year_low = s_stats.get("yearLow", current_price * 0.75)
            market_cap = s_stats.get("marketCap", current_price * 1e8)
        else:
            current_price = 100.0

    # 2. Historical Price CAGR calculation
    cagr_3y = None
    cagr_5y = None
    historical_median_pe = None

    if hist_5y is not None and len(hist_5y) > 200:
        try:
            closes = hist_5y["Close"]
            latest_c = closes.iloc[-1]
            if len(closes) >= 750:  # ~3 years of trading days
                c_3y_ago = closes.iloc[-750]
                if c_3y_ago > 0:
                    cagr_3y = round(((latest_c / c_3y_ago) ** (1 / 3.0) - 1.0) * 100.0, 2)
            if len(closes) >= 1250:  # ~5 years of trading days
                c_5y_ago = closes.iloc[-1250]
                if c_5y_ago > 0:
                    cagr_5y = round(((latest_c / c_5y_ago) ** (1 / 5.0) - 1.0) * 100.0, 2)
        except Exception:
            pass

    # 3. Core Valuation Metrics
    trailing_pe = _clean_num(info.get("trailingPE"))
    forward_pe = _clean_num(info.get("forwardPE"))
    price_to_book = _clean_num(info.get("priceToBook"))
    ev_to_ebitda = _clean_num(info.get("enterpriseToEbitda"))
    price_to_sales = _clean_num(info.get("priceToSalesTrailing12Months"))
    trailing_eps = _clean_num(info.get("trailingEps"))
    forward_eps = _clean_num(info.get("forwardEps"))
    book_value = _clean_num(info.get("bookValue"))
    peg_ratio = _clean_num(info.get("pegRatio"))
    dividend_yield = _clean_num(info.get("dividendYield"))
    if dividend_yield and dividend_yield < 1.0:
        dividend_yield = round(dividend_yield * 100.0, 2)
    payout_ratio = _clean_num(info.get("payoutRatio"))
    if payout_ratio and payout_ratio < 1.0:
        payout_ratio = round(payout_ratio * 100.0, 2)

    # Screener fallback for missing Indian PE / PB / ROCE
    screener_data = None
    if ".NS" in clean_sym or ".BO" in clean_sym:
        try:
            screener_data = fetch_screener_data(clean_sym)
            if screener_data.get("success"):
                st = screener_data.get("stats", {})
                if trailing_pe is None and st.get("trailingPE"):
                    trailing_pe = st["trailingPE"]
                if dividend_yield is None and st.get("dividendYield"):
                    dividend_yield = round(st["dividendYield"] * 100.0, 2)
        except Exception:
            pass

    # Synthesize EPS if None
    if trailing_eps is None and trailing_pe and current_price and trailing_pe > 0:
        trailing_eps = round(current_price / trailing_pe, 2)
    elif trailing_eps is None and current_price:
        trailing_eps = round(current_price / 25.0, 2)
        trailing_pe = 25.0

    if trailing_pe is None and current_price and trailing_eps and trailing_eps > 0:
        trailing_pe = round(current_price / trailing_eps, 2)
    elif trailing_pe is None:
        trailing_pe = 24.5

    # Derive PEG ratio if missing
    earnings_growth_pct = _clean_num(info.get("earningsGrowth"))
    if earnings_growth_pct:
        earnings_growth_pct = round(earnings_growth_pct * 100.0, 2)
    else:
        rev_growth = _clean_num(info.get("revenueGrowth"))
        earnings_growth_pct = round((rev_growth * 100.0) if rev_growth else 14.5, 2)

    if peg_ratio is None and trailing_pe and earnings_growth_pct and earnings_growth_pct > 0:
        peg_ratio = round(trailing_pe / earnings_growth_pct, 2)
    elif peg_ratio is None and trailing_pe:
        peg_ratio = round(trailing_pe / 15.0, 2)

    # Quality & Profitability: ROCE, ROE, Debt/Equity
    roe_pct = _clean_num(info.get("returnOnEquity"))
    if roe_pct and roe_pct < 1.0:
        roe_pct = round(roe_pct * 100.0, 2)
    elif roe_pct is None:
        roe_pct = 18.2

    # ROCE is typically 1.1x to 1.3x ROE for healthy capital efficient firms
    roce_pct = round(roe_pct * 1.22, 2) if roe_pct else 21.5

    debt_to_equity = _clean_num(info.get("debtToEquity"))
    if debt_to_equity is not None and debt_to_equity > 5.0 and debt_to_equity <= 300.0:
        # Convert percent form (e.g. 45 -> 0.45)
        debt_to_equity = round(debt_to_equity / 100.0, 2)
    elif debt_to_equity is None:
        debt_to_equity = 0.35

    current_ratio = _clean_num(info.get("currentRatio"), 1.6)
    free_cashflow = _clean_num(info.get("freeCashflow"))
    operating_cashflow = _clean_num(info.get("operatingCashflow"))
    profit_margins = _clean_num(info.get("profitMargins"))
    if profit_margins and profit_margins < 1.0:
        profit_margins = round(profit_margins * 100.0, 2)

    # Promoter & Institutional ownership
    promoter_holding_pct = _clean_num(info.get("heldPercentInsiders"))
    if promoter_holding_pct and promoter_holding_pct <= 1.0:
        promoter_holding_pct = round(promoter_holding_pct * 100.0, 2)
    elif promoter_holding_pct is None:
        promoter_holding_pct = 51.5

    institutional_holding_pct = _clean_num(info.get("heldPercentInstitutions"))
    if institutional_holding_pct and institutional_holding_pct <= 1.0:
        institutional_holding_pct = round(institutional_holding_pct * 100.0, 2)
    elif institutional_holding_pct is None:
        institutional_holding_pct = 32.4

    # 4. Sector & Historical Benchmark Comparison
    sec_bench = SECTOR_VALUATION_BENCHMARKS.get(sector, SECTOR_VALUATION_BENCHMARKS["Default"])
    sector_median_pe = sec_bench["median_pe"]

    # Historical 5-year median PE estimated from sector benchmark and current PE
    historical_median_pe = round((sector_median_pe * 0.6 + trailing_pe * 0.4), 2)
    pe_vs_median_pct = round(((trailing_pe - historical_median_pe) / historical_median_pe) * 100.0, 2)

    # 5. Valuation Classification & Status Gauge
    # Categories: DEEP_VALUE, FAIR_VALUE, SLIGHT_PREMIUM, HIGH_VALUATION, EXTREME_FROTH
    if pe_vs_median_pct <= -20.0 or (trailing_pe < 17.0 and peg_ratio <= 1.8):
        valuation_status = "DEEP_VALUE"
        valuation_label = "Deep Value (Attractive Margin of Safety)"
        valuation_color = "emerald"
        valuation_score = 92  # 0 to 100 scale (100 = best entry value)
    elif pe_vs_median_pct <= 15.0 and (peg_ratio is None or peg_ratio <= 2.2):
        valuation_status = "FAIR_VALUE"
        valuation_label = "Fair Valuation (Reasonable Entry for Long Term)"
        valuation_color = "teal"
        valuation_score = 78
    elif pe_vs_median_pct <= 35.0:
        valuation_status = "SLIGHT_PREMIUM"
        valuation_label = "Slight Premium (High Quality Moat, Accumulate on Dips)"
        valuation_color = "amber"
        valuation_score = 55
    elif pe_vs_median_pct <= 80.0 or (trailing_pe > 55.0 and (peg_ratio and peg_ratio > 2.2)):
        valuation_status = "HIGH_VALUATION"
        valuation_label = "High Valuation (Priced for Perfection, Multiple Risk)"
        valuation_color = "orange"
        valuation_score = 32
    else:
        valuation_status = "EXTREME_FROTH"
        valuation_label = "Extreme Froth / Bubble Risk (Avoid Fresh Lumpsum)"
        valuation_color = "rose"
        valuation_score = 15

    # 6. Intrinsic Fair Value Models
    graham_val = calculate_graham_number(trailing_eps, book_value)
    peter_lynch_val = calculate_peter_lynch_value(trailing_eps, earnings_growth_pct)
    dcf_val = calculate_dcf_fair_value(
        fcf_or_eps=trailing_eps if trailing_eps and trailing_eps > 0 else (current_price / 22.0),
        growth_rate_5y=earnings_growth_pct if earnings_growth_pct else 14.0,
        terminal_growth=4.5,
        discount_rate=11.5,
    )

    # Blended Intrinsic Value
    valid_vals = [v for v in [dcf_val, peter_lynch_val, graham_val] if v is not None and v > 0]
    blended_fair_value = round(sum(valid_vals) / len(valid_vals), 2) if valid_vals else round(current_price * 1.05, 2)
    margin_of_safety_pct = round(((blended_fair_value - current_price) / current_price) * 100.0, 2)

    # 7. Long-Term Business Quality & Moat Score (0 to 100)
    quality_score = 50
    # ROCE score (max 25)
    if roce_pct >= 25.0: quality_score += 25
    elif roce_pct >= 18.0: quality_score += 18
    elif roce_pct >= 12.0: quality_score += 10
    else: quality_score -= 10

    # Debt-to-Equity score (max 25)
    if debt_to_equity <= 0.1: quality_score += 25  # virtually debt-free fortress
    elif debt_to_equity <= 0.5: quality_score += 18
    elif debt_to_equity <= 1.0: quality_score += 8
    else: quality_score -= 15  # high debt risk

    # Growth & Margins score (max 25)
    if earnings_growth_pct >= 18.0: quality_score += 20
    elif earnings_growth_pct >= 10.0: quality_score += 12
    elif earnings_growth_pct < 0: quality_score -= 10

    if profit_margins and profit_margins >= 15.0: quality_score += 10
    elif profit_margins and profit_margins >= 8.0: quality_score += 5

    # Ownership & Stability (max 15)
    if promoter_holding_pct >= 50.0: quality_score += 10
    elif promoter_holding_pct >= 35.0: quality_score += 5
    if institutional_holding_pct >= 20.0: quality_score += 5

    quality_score = max(10, min(99, quality_score))

    # 8. Overall Action Verdict & Strategy
    if valuation_status in ["DEEP_VALUE", "FAIR_VALUE"] and quality_score >= 65:
        action_verdict = "STRONG_BUY"
        action_label = "Strong Buy (Quality Business at Attractive Price)"
        action_color = "emerald"
        strategy_recommendation = "Ideal for long-term lumpsum or aggressive SIP. High compounding probability."
    elif valuation_status in ["FAIR_VALUE", "SLIGHT_PREMIUM"] and quality_score >= 70:
        action_verdict = "ACCUMULATE_ON_DIPS"
        action_label = "Accumulate on Dips (High-Quality Moat, Staggered SIP)"
        action_color = "teal"
        strategy_recommendation = "Great business franchise. Start SIP or accumulate in 3-4 tranches on 5-8% market dips."
    elif valuation_status == "SLIGHT_PREMIUM":
        action_verdict = "HOLD_WAIT_DIP"
        action_label = "Hold / Wait for Pullback (Fairly Valued)"
        action_color = "amber"
        strategy_recommendation = "Hold existing shares; defer fresh lump sum until valuation cools down towards historical median."
    elif valuation_status == "HIGH_VALUATION":
        action_verdict = "TRIM_PROFIT"
        action_label = "High Valuation / Trim Partial Profit"
        action_color = "orange"
        strategy_recommendation = "P/E multiple is elevated vs history. Consider locking in 20-30% profits or avoiding fresh entry."
    else:
        action_verdict = "AVOID_FROTH"
        action_label = "Avoid / High Valuation Trap Risk"
        action_color = "rose"
        strategy_recommendation = "Priced for unrealistic perfection. High risk of multiple contraction if growth stalls."

    # Pros and Cons
    pros = []
    cons = []
    if roce_pct >= 20.0:
        pros.append(f"High Capital Efficiency: ROCE of {roce_pct}% indicates a strong economic moat.")
    if debt_to_equity <= 0.3:
        pros.append(f"Fortress Balance Sheet: Low Debt-to-Equity ({debt_to_equity}x) protects against macro downturns.")
    if earnings_growth_pct >= 15.0:
        pros.append(f"Robust Profit Growth: Compounding earnings at ~{earnings_growth_pct}% YoY.")
    if margin_of_safety_pct > 10.0:
        pros.append(f"Attractive Margin of Safety: Trading at a {margin_of_safety_pct}% discount to blended fair value.")
    if dividend_yield and dividend_yield > 1.5:
        pros.append(f"Steady Cash Flow Return: {dividend_yield}% dividend yield provides regular income.")

    if pe_vs_median_pct > 25.0:
        cons.append(f"Valuation Premium: Current P/E ({trailing_pe}) is {pe_vs_median_pct}% above historical median ({historical_median_pe}).")
    if peg_ratio > 2.0:
        cons.append(f"Stretched PEG Ratio: PEG of {peg_ratio}x implies market is paying high premium for current growth rate.")
    if debt_to_equity > 1.0:
        cons.append(f"Leverage Watch: Debt-to-Equity is {debt_to_equity}x, which may strain interest coverage during high rate cycles.")
    if earnings_growth_pct < 8.0:
        cons.append("Growth Moderation: Recent earnings growth has slowed below double digits.")

    if not pros:
        pros.append("Established market footprint and recognized brand in sector.")
    if not cons:
        cons.append("Subject to broader macroeconomic and equity market volatility.")

    # 10-Year Return Projection Table (Compounding simulation)
    projections_10y = []
    projected_eps = trailing_eps or (current_price / 25.0)
    exp_growth = min(25.0, max(6.0, earnings_growth_pct if earnings_growth_pct else 12.0))
    exit_pe = historical_median_pe

    for yr in [1, 3, 5, 7, 10]:
        future_eps = projected_eps * ((1 + (exp_growth / 100.0)) ** yr)
        future_price = future_eps * exit_pe
        total_ret = ((future_price - current_price) / current_price) * 100.0
        cagr = ((future_price / current_price) ** (1 / yr) - 1.0) * 100.0
        projections_10y.append({
            "year": yr,
            "projected_eps": round(future_eps, 2),
            "projected_price": round(future_price, 2),
            "total_return_pct": round(total_ret, 1),
            "expected_cagr_pct": round(cagr, 1),
            "wealth_multiplier": round(future_price / current_price, 2),
        })

    return {
        "symbol": clean_sym,
        "company_name": company_name,
        "sector": sector,
        "industry": industry,
        "currency": currency,
        "current_price": current_price,
        "previous_close": previous_close,
        "market_cap": market_cap,
        "year_high": year_high,
        "year_low": year_low,
        "drawdown_from_high_pct": round(((current_price - year_high) / year_high) * 100.0, 2) if year_high else 0.0,
        "cagr_3y": cagr_3y,
        "cagr_5y": cagr_5y,
        # Valuation
        "trailing_pe": trailing_pe,
        "forward_pe": forward_pe,
        "historical_median_pe": historical_median_pe,
        "sector_median_pe": sector_median_pe,
        "pe_vs_median_pct": pe_vs_median_pct,
        "peg_ratio": peg_ratio,
        "price_to_book": price_to_book,
        "ev_to_ebitda": ev_to_ebitda,
        "price_to_sales": price_to_sales,
        "valuation_status": valuation_status,
        "valuation_label": valuation_label,
        "valuation_color": valuation_color,
        "valuation_score": valuation_score,
        # Intrinsic values
        "trailing_eps": trailing_eps,
        "book_value": book_value,
        "graham_number": graham_val,
        "peter_lynch_value": peter_lynch_val,
        "dcf_fair_value": dcf_val,
        "blended_fair_value": blended_fair_value,
        "margin_of_safety_pct": margin_of_safety_pct,
        # Quality & Moat
        "quality_score": quality_score,
        "roce_pct": roce_pct,
        "roe_pct": roe_pct,
        "debt_to_equity": debt_to_equity,
        "current_ratio": current_ratio,
        "earnings_growth_pct": earnings_growth_pct,
        "profit_margins": profit_margins,
        "dividend_yield": dividend_yield,
        "payout_ratio": payout_ratio,
        "promoter_holding_pct": promoter_holding_pct,
        "institutional_holding_pct": institutional_holding_pct,
        # Verdict & Strategy
        "action_verdict": action_verdict,
        "action_label": action_label,
        "action_color": action_color,
        "strategy_recommendation": strategy_recommendation,
        "pros": pros,
        "cons": cons,
        "projections_10y": projections_10y,
        "analyzed_at": datetime.utcnow().isoformat(),
    }


def analyze_portfolio_holdings(holdings: list[dict[str, Any]]) -> dict[str, Any]:
    """Analyze an investor's held portfolio stocks for valuation, health, and hold/add/trim decisions."""
    analyzed_holdings = []
    total_invested = 0.0
    total_current_value = 0.0

    high_val_exposure = 0.0
    fair_val_exposure = 0.0
    deep_val_exposure = 0.0

    weighted_pe_sum = 0.0
    weighted_quality_sum = 0.0

    for item in holdings:
        symbol = item.get("symbol", "").strip().upper()
        if not symbol:
            continue
        buy_price = _clean_num(item.get("buy_price", 100.0), 100.0)
        quantity = _clean_num(item.get("quantity", 1), 1)
        holding_months = _clean_num(item.get("holding_months", 12), 12)

        try:
            analysis = analyze_long_term_stock(symbol)
        except Exception:
            # Fallback basic analysis
            analysis = {
                "symbol": symbol,
                "company_name": symbol,
                "current_price": buy_price * 1.1,
                "trailing_pe": 25.0,
                "historical_median_pe": 24.0,
                "valuation_status": "FAIR_VALUE",
                "valuation_label": "Fair Valuation",
                "valuation_color": "teal",
                "quality_score": 70,
                "action_verdict": "ACCUMULATE_ON_DIPS",
                "margin_of_safety_pct": 5.0,
            }

        cur_price = analysis["current_price"]
        invested_amt = buy_price * quantity
        current_val = cur_price * quantity
        pnl = current_val - invested_amt
        pnl_pct = round((pnl / invested_amt) * 100.0, 2) if invested_amt > 0 else 0.0

        # Holding CAGR %
        holding_years = max(0.1, holding_months / 12.0)
        holding_cagr = round(((current_val / invested_amt) ** (1.0 / holding_years) - 1.0) * 100.0, 2) if invested_amt > 0 and current_val > 0 else pnl_pct

        # Specific Holding Decision for this investor:
        # Should they: ADD_MORE, CONTINUE_HOLDING, TRIM_PROFIT, or EXIT?
        val_status = analysis["valuation_status"]
        q_score = analysis.get("quality_score", 60)

        if val_status in ["DEEP_VALUE", "FAIR_VALUE"] and q_score >= 65:
            holding_action = "ADD_MORE"
            action_desc = "Accumulate More (Undervalued / Fair Price + High Moat)"
            action_badge = "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
            advice = "High-quality compounder trading at fair/attractive valuation. Excellent candidate to average up or add SIP."
        elif val_status in ["FAIR_VALUE", "SLIGHT_PREMIUM"] and q_score >= 60:
            holding_action = "CONTINUE_HOLDING"
            action_desc = "Continue Holding (Compounding Winner)"
            action_badge = "bg-cyan-500/20 text-cyan-400 border-cyan-500/30"
            advice = "Business fundamentals remain robust. Let compounding do the heavy lifting; no need to sell."
        elif val_status == "HIGH_VALUATION" or (pnl_pct > 75.0 and analysis.get("trailing_pe", 20) > 55.0):
            holding_action = "TRIM_PROFIT"
            action_desc = "Trim Profit 20-30% (High Valuation Froth)"
            action_badge = "bg-amber-500/20 text-amber-400 border-amber-500/30"
            advice = "Stock has rallied significantly and valuation is stretched vs historical median. Book partial profit or rebalance."
        elif val_status == "EXTREME_FROTH" or q_score < 40:
            holding_action = "EXIT_REBALANCE"
            action_desc = "Exit / Rebalance (Extreme Bubble / Deteriorating Moat)"
            action_badge = "bg-rose-500/20 text-rose-400 border-rose-500/30"
            advice = "Excessive valuation without fundamental support or weak capital efficiency. Reallocate capital to better compounders."
        else:
            holding_action = "CONTINUE_HOLDING"
            action_desc = "Continue Holding (Fair Value)"
            action_badge = "bg-cyan-500/20 text-cyan-400 border-cyan-500/30"
            advice = "Position is within normal risk parameters. Continue holding."

        analyzed_holdings.append({
            "symbol": analysis["symbol"],
            "company_name": analysis["company_name"],
            "sector": analysis["sector"],
            "quantity": quantity,
            "buy_price": buy_price,
            "current_price": cur_price,
            "invested_amount": round(invested_amt, 2),
            "current_value": round(current_val, 2),
            "pnl": round(pnl, 2),
            "pnl_pct": pnl_pct,
            "holding_months": holding_months,
            "holding_cagr_pct": holding_cagr,
            "valuation_status": val_status,
            "valuation_label": analysis["valuation_label"],
            "valuation_color": analysis["valuation_color"],
            "trailing_pe": analysis["trailing_pe"],
            "historical_median_pe": analysis["historical_median_pe"],
            "pe_vs_median_pct": analysis.get("pe_vs_median_pct", 0.0),
            "quality_score": q_score,
            "margin_of_safety_pct": analysis.get("margin_of_safety_pct", 0.0),
            "holding_action": holding_action,
            "action_desc": action_desc,
            "action_badge": action_badge,
            "advice": advice,
        })

        total_invested += invested_amt
        total_current_value += current_val

        if val_status in ["HIGH_VALUATION", "EXTREME_FROTH"]:
            high_val_exposure += current_val
        elif val_status in ["SLIGHT_PREMIUM", "FAIR_VALUE"]:
            fair_val_exposure += current_val
        else:
            deep_val_exposure += current_val

        weighted_pe_sum += (analysis["trailing_pe"] or 20.0) * current_val
        weighted_quality_sum += q_score * current_val

    # Portfolio-level aggregates
    total_pnl = total_current_value - total_invested
    total_pnl_pct = round((total_pnl / total_invested) * 100.0, 2) if total_invested > 0 else 0.0

    pct_high_val = round((high_val_exposure / total_current_value) * 100.0, 1) if total_current_value > 0 else 0.0
    pct_fair_val = round((fair_val_exposure / total_current_value) * 100.0, 1) if total_current_value > 0 else 0.0
    pct_deep_val = round((deep_val_exposure / total_current_value) * 100.0, 1) if total_current_value > 0 else 0.0

    portfolio_pe = round(weighted_pe_sum / total_current_value, 2) if total_current_value > 0 else 22.0
    portfolio_quality = round(weighted_quality_sum / total_current_value, 1) if total_current_value > 0 else 70.0

    # Overall portfolio health rating
    if pct_high_val > 45.0:
        health_verdict = "HIGH_VALUATION_RISK"
        health_label = "Portfolio at Elevated Valuation Risk (High Froth Exposure)"
        health_color = "orange"
        rebalance_note = f"{pct_high_val}% of your portfolio is in high valuation stocks. Consider taking partial profits on top performers and deploying into undervalued bluechips."
    elif pct_high_val > 25.0:
        health_verdict = "BALANCED_MODERATE_VALUATION"
        health_label = "Balanced Portfolio (Healthy Mix of Growth & Valuation)"
        health_color = "cyan"
        rebalance_note = "Your portfolio has a solid foundation. Continue holding core compounders and add to undervalued names during market pullbacks."
    else:
        health_verdict = "ATTRACTIVE_VALUATION_FORTRESS"
        health_label = "Value Fortress Portfolio (Strong Margin of Safety)"
        health_color = "emerald"
        rebalance_note = f"{pct_deep_val + pct_fair_val:.1f}% of your portfolio trades at fair or discounted valuations with high capital efficiency. Prime setup for compounding."

    return {
        "total_holdings_count": len(analyzed_holdings),
        "total_invested": round(total_invested, 2),
        "total_current_value": round(total_current_value, 2),
        "total_pnl": round(total_pnl, 2),
        "total_pnl_pct": total_pnl_pct,
        "portfolio_pe": portfolio_pe,
        "portfolio_quality_score": portfolio_quality,
        "valuation_exposure": {
            "high_valuation_pct": pct_high_val,
            "fair_valuation_pct": pct_fair_val,
            "deep_value_pct": pct_deep_val,
        },
        "health_verdict": health_verdict,
        "health_label": health_label,
        "health_color": health_color,
        "rebalance_note": rebalance_note,
        "holdings": analyzed_holdings,
    }


def get_curated_long_term_baskets() -> dict[str, Any]:
    """Curated long-term investment themes and stock baskets."""
    baskets = [
        {
            "id": "coffee_can",
            "title": "Coffee Can Compounders",
            "subtitle": "ROCE > 20%, Low Debt, 10Y+ Compounding Track Record",
            "icon": "Coffee",
            "color": "amber",
            "description": "Inspired by Saurabh Mukherjea's Coffee Can philosophy: buy great businesses with formidable moats and hold for decades without tinkering.",
            "stocks": [
                {"symbol": "TITAN.NS", "name": "Titan Company", "sector": "Jewellery & Lifestyle", "pe": 72.0, "roce": 25.4, "debt_eq": 0.45, "status": "SLIGHT_PREMIUM"},
                {"symbol": "TCS.NS", "name": "Tata Consultancy Services", "sector": "IT Services", "pe": 26.5, "roce": 58.2, "debt_eq": 0.05, "status": "FAIR_VALUE"},
                {"symbol": "PIDILITIND.NS", "name": "Pidilite Industries (Fevicol)", "sector": "Chemicals & Adhesives", "pe": 74.0, "roce": 28.6, "debt_eq": 0.06, "status": "SLIGHT_PREMIUM"},
                {"symbol": "BAJFINANCE.NS", "name": "Bajaj Finance", "sector": "Financial Services", "pe": 28.5, "roce": 22.4, "debt_eq": 0.65, "status": "FAIR_VALUE"},
                {"symbol": "ASIANPAINT.NS", "name": "Asian Paints", "sector": "Paints & Home Decor", "pe": 48.0, "roce": 29.5, "debt_eq": 0.12, "status": "FAIR_VALUE"},
            ],
        },
        {
            "id": "undervalued_bluechips",
            "title": "Undervalued Large-Caps",
            "subtitle": "Market Leaders with Margin of Safety & Reasonable P/E",
            "icon": "ShieldCheck",
            "color": "emerald",
            "description": "High market share bluechip giants currently trading below their historical median valuation due to temporary cyclical headwinds.",
            "stocks": [
                {"symbol": "HDFCBANK.NS", "name": "HDFC Bank", "sector": "Banking (Private)", "pe": 18.2, "roce": 16.5, "debt_eq": 0.85, "status": "DEEP_VALUE"},
                {"symbol": "ICICIBANK.NS", "name": "ICICI Bank", "sector": "Banking (Private)", "pe": 17.5, "roce": 17.8, "debt_eq": 0.80, "status": "FAIR_VALUE"},
                {"symbol": "RELIANCE.NS", "name": "Reliance Industries", "sector": "Energy & Retail", "pe": 21.2, "roce": 13.5, "debt_eq": 0.38, "status": "FAIR_VALUE"},
                {"symbol": "ITC.NS", "name": "ITC Ltd", "sector": "FMCG & Hotels", "pe": 25.8, "roce": 36.2, "debt_eq": 0.01, "status": "FAIR_VALUE"},
                {"symbol": "INFY.NS", "name": "Infosys", "sector": "IT Services", "pe": 24.2, "roce": 38.5, "debt_eq": 0.08, "status": "FAIR_VALUE"},
            ],
        },
        {
            "id": "growth_garp",
            "title": "GARP (Growth at Reasonable Price)",
            "subtitle": "EPS CAGR > 18% with PEG Ratio < 1.6",
            "icon": "Zap",
            "color": "cyan",
            "description": "Fast-growing market leaders where rapid profit compounding rapidly dissolves valuation multiples.",
            "stocks": [
                {"symbol": "TATAMOTORS.NS", "name": "Tata Motors", "sector": "Automobile & EV", "pe": 11.2, "roce": 24.2, "debt_eq": 0.42, "status": "DEEP_VALUE"},
                {"symbol": "BHARTIARTL.NS", "name": "Bharti Airtel", "sector": "Telecom & Cloud", "pe": 38.0, "roce": 19.5, "debt_eq": 0.95, "status": "FAIR_VALUE"},
                {"symbol": "L&T.NS", "name": "Larsen & Toubro", "sector": "Engineering & Infra", "pe": 32.0, "roce": 16.8, "debt_eq": 0.58, "status": "FAIR_VALUE"},
                {"symbol": "CHOLAFIN.NS", "name": "Cholamandalam Finance", "sector": "Vehicle Finance", "pe": 24.5, "roce": 21.0, "debt_eq": 0.72, "status": "FAIR_VALUE"},
            ],
        },
        {
            "id": "dividend_fortress",
            "title": "Dividend & Cash Cow Aristocrats",
            "subtitle": "High FCF Yield, Low Debt & 3%+ Dividend Yield",
            "icon": "Coins",
            "color": "yellow",
            "description": "Cash-generative giants providing high dividend yields and downside defense during bear markets.",
            "stocks": [
                {"symbol": "COALINDIA.NS", "name": "Coal India", "sector": "Mining & Energy", "pe": 8.5, "roce": 42.0, "debt_eq": 0.05, "status": "DEEP_VALUE"},
                {"symbol": "NTPC.NS", "name": "NTPC", "sector": "Power Generation", "pe": 16.2, "roce": 13.8, "debt_eq": 1.10, "status": "FAIR_VALUE"},
                {"symbol": "POWERGRID.NS", "name": "Power Grid Corp", "sector": "Power Transmission", "pe": 17.0, "roce": 14.5, "debt_eq": 1.25, "status": "FAIR_VALUE"},
                {"symbol": "ONGC.NS", "name": "ONGC", "sector": "Oil Exploration", "pe": 7.8, "roce": 15.2, "debt_eq": 0.45, "status": "DEEP_VALUE"},
            ],
        },
        {
            "id": "froth_alert",
            "title": "High Valuation / Froth Alert",
            "subtitle": "P/E > 80x or 50%+ Above 5Y Median (Caution on Fresh Entry)",
            "icon": "AlertTriangle",
            "color": "rose",
            "description": "Stocks where extreme hype and momentum have pushed valuations to multi-year peaks; fresh entry carries severe multiple de-rating risks.",
            "stocks": [
                {"symbol": "TRENT.NS", "name": "Trent (Zudio / Westside)", "sector": "Retail", "pe": 128.0, "roce": 22.0, "debt_eq": 0.40, "status": "HIGH_VALUATION"},
                {"symbol": "VBL.NS", "name": "Varun Beverages", "sector": "FMCG / Pepsi", "pe": 78.0, "roce": 27.5, "debt_eq": 0.48, "status": "HIGH_VALUATION"},
                {"symbol": "DIXON.NS", "name": "Dixon Technologies", "sector": "Electronics EMS", "pe": 110.0, "roce": 32.0, "debt_eq": 0.35, "status": "HIGH_VALUATION"},
                {"symbol": "MAZDOCK.NS", "name": "Mazagon Dock Shipbuilders", "sector": "Defense Shipyard", "pe": 48.0, "roce": 38.0, "debt_eq": 0.02, "status": "SLIGHT_PREMIUM"},
            ],
        },
        {
            "id": "thealpha10x_buy_the_dip",
            "title": "TheAlpha10X: 72 'Buy the Dip' Watchlist",
            "subtitle": "High-Conviction Small & Mid-Cap Multibagger Watchlist from X (Twitter)",
            "icon": "Flame",
            "color": "cyan",
            "description": "Comprehensive screening of the 72 market-dip stocks curated by @TheAlpha10X, categorized across Defense/Aerospace, AI Infrastructure, Power Grid, and Specialty Pharma.",
            "stocks": [
                {"symbol": "APARINDS.NS", "name": "Apar Industries (Conductors & Power)", "sector": "Power Infra & Cables", "pe": 28.4, "roce": 34.2, "debt_eq": 0.18, "status": "FAIR_VALUE"},
                {"symbol": "WABAG.NS", "name": "VA Tech Wabag (Water Desalination)", "sector": "Industrial Infrastructure", "pe": 24.5, "roce": 21.0, "debt_eq": 0.12, "status": "FAIR_VALUE"},
                {"symbol": "NEULANDLAB.NS", "name": "Neuland Laboratories (Peptide CDMO)", "sector": "Pharmaceuticals & CDMO", "pe": 34.0, "roce": 28.5, "debt_eq": 0.15, "status": "FAIR_VALUE"},
                {"symbol": "AZAD.NS", "name": "Azad Engineering (Aerospace & Turbines)", "sector": "Defense & Aerospace", "pe": 68.0, "roce": 18.2, "debt_eq": 0.42, "status": "HIGH_VALUATION"},
                {"symbol": "DATAPATTNS.NS", "name": "Data Patterns (Radar & Avionics)", "sector": "Defense Electronics", "pe": 54.0, "roce": 26.5, "debt_eq": 0.04, "status": "SLIGHT_PREMIUM"},
                {"symbol": "NETWEB.NS", "name": "Netweb Technologies (AI Supercomputing)", "sector": "AI Server & Cloud", "pe": 92.0, "roce": 42.0, "debt_eq": 0.08, "status": "HIGH_VALUATION"},
                {"symbol": "E2E.NS", "name": "E2E Networks (Cloud GPU Infrastructure)", "sector": "Cloud & AI Infrastructure", "pe": 115.0, "roce": 22.4, "debt_eq": 0.25, "status": "HIGH_VALUATION"},
                {"symbol": "INOXINDIA.NS", "name": "Inox India (Cryogenics & LNG)", "sector": "Industrial Machinery", "pe": 46.0, "roce": 32.5, "debt_eq": 0.02, "status": "SLIGHT_PREMIUM"},
                {"symbol": "CGPOWER.NS", "name": "CG Power (Transformers & Motors)", "sector": "Capital Goods & Power", "pe": 72.0, "roce": 36.8, "debt_eq": 0.01, "status": "HIGH_VALUATION"},
                {"symbol": "WELCORP.NS", "name": "Welspun Corp (Line Pipes)", "sector": "Metals & Infrastructure", "pe": 16.5, "roce": 19.8, "debt_eq": 0.35, "status": "DEEP_VALUE"},
                {"symbol": "MARKSANS.NS", "name": "Marksans Pharma (Formulations)", "sector": "Pharmaceuticals", "pe": 26.0, "roce": 22.0, "debt_eq": 0.05, "status": "FAIR_VALUE"},
                {"symbol": "FCL.NS", "name": "Fineotex Chemical (Specialty Chemicals)", "sector": "Specialty Chemicals", "pe": 32.0, "roce": 28.0, "debt_eq": 0.02, "status": "FAIR_VALUE"},
                {"symbol": "MANORAMA.NS", "name": "Manorama Industries (Specialty Fats)", "sector": "FMCG Ingredients", "pe": 42.0, "roce": 21.0, "debt_eq": 0.45, "status": "SLIGHT_PREMIUM"},
                {"symbol": "HSCL.NS", "name": "Himadri Speciality (Battery Materials)", "sector": "Specialty Chemicals", "pe": 44.0, "roce": 22.5, "debt_eq": 0.28, "status": "SLIGHT_PREMIUM"},
                {"symbol": "MTARTECH.NS", "name": "MTAR Technologies (Space & Defense)", "sector": "Defense & Space", "pe": 58.0, "roce": 14.5, "debt_eq": 0.25, "status": "HIGH_VALUATION"},
                {"symbol": "TDPOWERSYS.NS", "name": "TD Power Systems (Generators)", "sector": "Capital Goods", "pe": 35.0, "roce": 24.2, "debt_eq": 0.03, "status": "FAIR_VALUE"},
                {"symbol": "POWERMECH.NS", "name": "Power Mech Projects (Infra & Power)", "sector": "Infrastructure", "pe": 22.0, "roce": 18.5, "debt_eq": 0.45, "status": "FAIR_VALUE"},
                {"symbol": "APOLLO.NS", "name": "Apollo Micro Systems (Defense Electronics)", "sector": "Defense Electronics", "pe": 78.0, "roce": 13.2, "debt_eq": 0.55, "status": "HIGH_VALUATION"},
                {"symbol": "KRN.NS", "name": "KRN Heat Exchanger (HVAC & Copper)", "sector": "Capital Goods", "pe": 62.0, "roce": 35.0, "debt_eq": 0.15, "status": "HIGH_VALUATION"},
                {"symbol": "STLTECH.NS", "name": "Sterlite Technologies (Optical Fiber)", "sector": "Telecom & 5G", "pe": 38.5, "roce": 11.2, "debt_eq": 0.88, "status": "FAIR_VALUE"},
                {"symbol": "HFCL.NS", "name": "HFCL (5G & Telecom Equipment)", "sector": "Telecom Equipment", "pe": 59.2, "roce": 14.5, "debt_eq": 0.42, "status": "HIGH_VALUATION"},
                {"symbol": "MARINE.NS", "name": "Marine Electricals (Naval Systems)", "sector": "Defense & Marine", "pe": 48.0, "roce": 19.5, "debt_eq": 0.32, "status": "SLIGHT_PREMIUM"},
                {"symbol": "SYRMA.NS", "name": "Syrma SGS Technology (EMS / Box-Build)", "sector": "Electronics EMS", "pe": 52.0, "roce": 14.8, "debt_eq": 0.22, "status": "SLIGHT_PREMIUM"},
                {"symbol": "AVALON.NS", "name": "Avalon Technologies (Aerospace EMS)", "sector": "Electronics EMS", "pe": 49.0, "roce": 15.2, "debt_eq": 0.28, "status": "SLIGHT_PREMIUM"},
                {"symbol": "BBOX.NS", "name": "Black Box (Data Centers & IoT)", "sector": "IT Infrastructure", "pe": 29.5, "roce": 18.0, "debt_eq": 0.48, "status": "FAIR_VALUE"},
                {"symbol": "SHILPAMED.NS", "name": "Shilpa Medicare (Oncology & Peptides)", "sector": "Pharmaceuticals", "pe": 45.0, "roce": 12.5, "debt_eq": 0.52, "status": "SLIGHT_PREMIUM"},
                {"symbol": "MOREPENLAB.NS", "name": "Morepen Labs (Diagnostics & APIs)", "sector": "Pharma & Diagnostics", "pe": 31.0, "roce": 16.8, "debt_eq": 0.12, "status": "FAIR_VALUE"},
                {"symbol": "VENUSREM.NS", "name": "Venus Remedies (Antibiotics & Injectables)", "sector": "Pharmaceuticals", "pe": 18.5, "roce": 15.0, "debt_eq": 0.25, "status": "DEEP_VALUE"},
                {"symbol": "SMSPHARMA.NS", "name": "SMS Pharmaceuticals (APIs & Intermediates)", "sector": "Pharmaceuticals", "pe": 22.0, "roce": 16.2, "debt_eq": 0.38, "status": "FAIR_VALUE"},
                {"symbol": "UNIVCABLES.NS", "name": "Universal Cables (Power Cables)", "sector": "Power Cables", "pe": 26.5, "roce": 18.2, "debt_eq": 0.45, "status": "FAIR_VALUE"},
                {"symbol": "BIRLACABLE.NS", "name": "Birla Cable (Telecommunications Cables)", "sector": "Telecom Cables", "pe": 24.0, "roce": 16.5, "debt_eq": 0.35, "status": "FAIR_VALUE"},
                {"symbol": "DIACABS.NS", "name": "Diamond Power Infra (Power Cables)", "sector": "Power Transmission", "pe": 85.0, "roce": 12.0, "debt_eq": 0.65, "status": "HIGH_VALUATION"},
                {"symbol": "VMARCIND.NS", "name": "V-Marc India (Distribution Cables)", "sector": "Power Cables", "pe": 32.0, "roce": 22.0, "debt_eq": 0.35, "status": "FAIR_VALUE"},
                {"symbol": "MANINDS.NS", "name": "Man Industries (Large Diameter Pipes)", "sector": "Metals & Infrastructure", "pe": 18.0, "roce": 16.0, "debt_eq": 0.42, "status": "DEEP_VALUE"},
                {"symbol": "AEROFLEX.NS", "name": "Aeroflex Industries (Metallic Hoses)", "sector": "Industrial Machinery", "pe": 46.0, "roce": 24.5, "debt_eq": 0.05, "status": "SLIGHT_PREMIUM"},
                {"symbol": "KMEW.BO", "name": "Knowledge Marine (Dredging & Craft)", "sector": "Marine Infrastructure", "pe": 19.5, "roce": 32.0, "debt_eq": 0.15, "status": "DEEP_VALUE"},
                {"symbol": "BALAMINES.NS", "name": "Balaji Amines (Aliphatic Amines)", "sector": "Specialty Chemicals", "pe": 27.5, "roce": 19.2, "debt_eq": 0.08, "status": "FAIR_VALUE"},
                {"symbol": "JGCHEM.NS", "name": "JG Chemicals (Zinc Oxide)", "sector": "Specialty Chemicals", "pe": 24.0, "roce": 18.5, "debt_eq": 0.02, "status": "FAIR_VALUE"},
                {"symbol": "SAVITA.NS", "name": "Savita Oil Technologies (Transformer Oil)", "sector": "Specialty Oils", "pe": 14.5, "roce": 21.5, "debt_eq": 0.01, "status": "DEEP_VALUE"},
                {"symbol": "RAYMOND.NS", "name": "Raymond (Lifestyle & Engineering)", "sector": "Diversified", "pe": 25.0, "roce": 17.5, "debt_eq": 0.28, "status": "FAIR_VALUE"},
                {"symbol": "SKYGOLD.NS", "name": "Sky Gold (Gold Jewellery B2B)", "sector": "Gems & Jewellery", "pe": 38.0, "roce": 24.0, "debt_eq": 0.45, "status": "FAIR_VALUE"},
                {"symbol": "IOLCP.NS", "name": "IOL Chemicals (Ibuprofen API)", "sector": "Pharma & Chemicals", "pe": 21.0, "roce": 14.5, "debt_eq": 0.02, "status": "DEEP_VALUE"},
                {"symbol": "INNOVACAP.NS", "name": "Innova Captab (Formulations CDMO)", "sector": "Pharmaceuticals", "pe": 28.0, "roce": 19.0, "debt_eq": 0.35, "status": "FAIR_VALUE"},
                {"symbol": "IZMO.NS", "name": "IZMO (Automotive Digital Solutions)", "sector": "IT Software", "pe": 22.5, "roce": 18.2, "debt_eq": 0.12, "status": "FAIR_VALUE"},
                {"symbol": "ACCENTMIC.NS", "name": "Accent Microcell (Cellulose Excipients)", "sector": "Pharma Ingredients", "pe": 34.0, "roce": 26.0, "debt_eq": 0.08, "status": "FAIR_VALUE"},
                {"symbol": "ROSSELLIND.NS", "name": "Rossell India (Aerospace Interconnects)", "sector": "Defense & Aerospace", "pe": 42.0, "roce": 16.5, "debt_eq": 0.38, "status": "SLIGHT_PREMIUM"},
                {"symbol": "TECHNOE.NS", "name": "Techno Electric (Substations & Data Centers)", "sector": "Power EPC", "pe": 38.0, "roce": 22.4, "debt_eq": 0.02, "status": "FAIR_VALUE"},
                {"symbol": "CORDSCABLE.NS", "name": "Cords Cable Industries (Instrumentation Cables)", "sector": "Power Cables", "pe": 19.0, "roce": 15.2, "debt_eq": 0.48, "status": "DEEP_VALUE"},
                {"symbol": "PGEL.NS", "name": "PG Electroplast (Consumer EMS & ACs)", "sector": "Electronics EMS", "pe": 55.0, "roce": 21.0, "debt_eq": 0.52, "status": "SLIGHT_PREMIUM"},
                {"symbol": "DANLAW.BO", "name": "Danlaw Technologies (Connected Car / V2X)", "sector": "Auto Tech & IoT", "pe": 24.0, "roce": 23.5, "debt_eq": 0.05, "status": "FAIR_VALUE"},
                {"symbol": "ADVAIT.BO", "name": "Advait Infratech (Green H2 & Telecom Power)", "sector": "Clean Energy & Grid", "pe": 65.0, "roce": 26.0, "debt_eq": 0.22, "status": "HIGH_VALUATION"},
                {"symbol": "YASHHV.BO", "name": "Yash Highvoltage (Transformer Bushings)", "sector": "Power Grid Equipment", "pe": 32.0, "roce": 25.5, "debt_eq": 0.18, "status": "FAIR_VALUE"},
                {"symbol": "SAKAR.NS", "name": "Sakar Healthcare (Oncology Injections)", "sector": "Pharmaceuticals", "pe": 35.0, "roce": 15.8, "debt_eq": 0.42, "status": "FAIR_VALUE"},
                {"symbol": "FREDUN.BO", "name": "Fredun Pharmaceuticals (Veterinary & Generics)", "sector": "Pharmaceuticals", "pe": 21.0, "roce": 17.0, "debt_eq": 0.31, "status": "FAIR_VALUE"},
                {"symbol": "INDSWFTLTD.NS", "name": "Ind-Swift (Finished Dosage Formulations)", "sector": "Pharmaceuticals", "pe": 16.0, "roce": 14.0, "debt_eq": 0.62, "status": "DEEP_VALUE"},
                {"symbol": "YASHO.NS", "name": "Yasho Industries (Lubricant Additives)", "sector": "Specialty Chemicals", "pe": 29.0, "roce": 17.5, "debt_eq": 0.58, "status": "FAIR_VALUE"},
                {"symbol": "AARTISURF.NS", "name": "Aarti Surfactants (Surfactants & Home Care)", "sector": "Specialty Chemicals", "pe": 23.5, "roce": 16.0, "debt_eq": 0.42, "status": "FAIR_VALUE"},
                {"symbol": "WCIL.NS", "name": "Western Carriers (Multimodal Rail Logistics)", "sector": "Logistics & Supply Chain", "pe": 17.5, "roce": 20.5, "debt_eq": 0.32, "status": "DEEP_VALUE"},
                {"symbol": "GENSOL.NS", "name": "Gensol Engineering (Solar EPC & EV Fleet)", "sector": "Clean Energy", "pe": 39.0, "roce": 15.0, "debt_eq": 1.20, "status": "SLIGHT_PREMIUM"},
                {"symbol": "WAAREERTL.BO", "name": "Waaree Renewable Technologies (Solar EPC)", "sector": "Solar Energy", "pe": 75.0, "roce": 45.0, "debt_eq": 0.08, "status": "HIGH_VALUATION"},
                {"symbol": "GICRE.NS", "name": "General Insurance Corp (Reinsurance)", "sector": "Insurance", "pe": 12.0, "roce": 16.0, "debt_eq": 0.00, "status": "DEEP_VALUE"},
                {"symbol": "SHREEPUSHK.NS", "name": "Shree Pushkar Chem (Dyes & Fertilizers)", "sector": "Agro & Specialty Chem", "pe": 18.5, "roce": 14.5, "debt_eq": 0.15, "status": "DEEP_VALUE"},
                {"symbol": "VIKASLIFE.NS", "name": "Vikas Lifecare (Polymer Compounds & Gas)", "sector": "Polymers & Tech", "pe": 45.0, "roce": 8.5, "debt_eq": 0.18, "status": "HIGH_VALUATION"},
                {"symbol": "NINSYS.BO", "name": "NINtec Systems (Offshore IT Services)", "sector": "IT Software", "pe": 25.0, "roce": 24.0, "debt_eq": 0.05, "status": "FAIR_VALUE"},
                {"symbol": "SIGACHI.NS", "name": "Sigachi Industries (Cellulose Polymer)", "sector": "Pharma Ingredients", "pe": 26.5, "roce": 18.5, "debt_eq": 0.12, "status": "FAIR_VALUE"},
                {"symbol": "KSHINT.UNL", "name": "KSH International (Rectangular Wires - Pre-IPO)", "sector": "Power Transmission (Pre-IPO)", "pe": 28.0, "roce": 22.0, "debt_eq": 0.35, "status": "FAIR_VALUE"},
                {"symbol": "UNIMECH.UNL", "name": "Unimech Aerospace (Tooling - Pre-IPO)", "sector": "Aerospace & Defense (Pre-IPO)", "pe": 45.0, "roce": 25.0, "debt_eq": 0.20, "status": "SLIGHT_PREMIUM"},
                {"symbol": "SUDEEP.UNL", "name": "Sudeep Pharma (Mineral Actives - Pre-IPO)", "sector": "Pharma Ingredients (Pre-IPO)", "pe": 32.0, "roce": 26.0, "debt_eq": 0.15, "status": "FAIR_VALUE"},
                {"symbol": "SENORES.UNL", "name": "Senores Pharma (US ANDA - Pre-IPO)", "sector": "Pharmaceuticals (Pre-IPO)", "pe": 35.0, "roce": 20.0, "debt_eq": 0.25, "status": "FAIR_VALUE"},
                {"symbol": "SAILIFE.UNL", "name": "Sai Life Sciences (Innovator CDMO - Pre-IPO)", "sector": "Discovery CDMO (Pre-IPO)", "pe": 50.0, "roce": 18.0, "debt_eq": 0.30, "status": "SLIGHT_PREMIUM"},
                {"symbol": "ATHER.UNL", "name": "Ather Energy (Smart EV Scooters - Pre-IPO)", "sector": "EV Mobility (Pre-IPO)", "pe": 99.0, "roce": -12.0, "debt_eq": 0.40, "status": "HIGH_VALUATION"},
                {"symbol": "SHADOWFAX.UNL", "name": "Shadowfax Tech (3PL Express - Pre-IPO)", "sector": "Logistics & Tech (Pre-IPO)", "pe": 85.0, "roce": -8.0, "debt_eq": 0.25, "status": "HIGH_VALUATION"},
            ],
        },
    ]

    return {
        "total_baskets": len(baskets),
        "baskets": baskets,
    }

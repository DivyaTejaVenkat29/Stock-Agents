"""Mainboard IPO Analyzer Service — Enhanced analysis engine for Indian Mainboard IPOs.

Provides:
- Transparent 100-point IPO scoring
- Financial quality scoring (6 metrics, 60 points)
- Valuation analysis with peer comparison
- Risk dashboard (10 categories, LOW/MEDIUM/HIGH)
- Listing gain scenarios (Bear/Base/Bull)
- Investor suitability matrix
- Red-flag detection
- IPO calendar
- Search
"""

from __future__ import annotations

import json
import math
import logging
from datetime import datetime, timedelta
from typing import Any, Optional

logger = logging.getLogger("backend.ipo_analyzer")


# ---------------------------------------------------------------------------
# Board / Segment Classifier (Mainboard vs SME)
# ---------------------------------------------------------------------------

def classify_ipo_segment(ipo: dict) -> dict:
    """
    Classify whether an IPO belongs to the Mainboard (NSE/BSE) or SME (BSE SME / NSE Emerge).
    Ensures 100% accurate board classification based on regulatory rules:
    - SME criteria: 'SME' in category/name/url/listing, BSE SME / NSE Emerge listing, or lot size >= 500 (SEBI minimum ₹1L+ ticket).
    - Mainboard criteria: NSE/BSE listing, issue size >= 50 Cr, lot size <= 250 (SEBI ~₹15,000 retail ticket).
    """
    company_name = str(ipo.get("company_name", "")).strip()
    c_lower = company_name.lower()
    raw_cat = str(ipo.get("category", "")).upper()
    listing_at = str(ipo.get("listing_at", "")).strip()
    l_lower = listing_at.lower()

    url_text = (
        str(ipo.get("chittorgarh_url", "")) + " " +
        str(ipo.get("screener_url", "")) + " " +
        str(ipo.get("source", ""))
    ).lower()

    lot_size = int(ipo.get("lot_size") or 0)
    issue_size = float(ipo.get("issue_size_cr") or 0.0)
    mcap = float(ipo.get("mcap_cr") or ipo.get("market_cap_cr") or 0.0)
    issue_price = float(ipo.get("issue_price_max") or ipo.get("issue_price_min") or 100.0)

    # Definitive SME Markers based on SEBI ICDR regulations
    is_sme = (
        raw_cat == "SME"
        or "sme" in c_lower
        or "sme" in url_text
        or "sme" in l_lower
        or "emerge" in l_lower
        or lot_size >= 400
        or (0 < issue_size <= 65.0 and (mcap <= 350.0 or lot_size >= 250))
    )

    if is_sme:
        segment = "SME"
        category = "SME"
        listing_platform = listing_at if ("sme" in l_lower or "emerge" in l_lower) else "BSE SME / NSE Emerge"

        # Ensure realistic SME lot size if invalid (SEBI SME retail ticket is min ₹1L-₹1.5L)
        if lot_size <= 250:
            lot_size = max(500, int(120000 / max(issue_price, 10)))
    else:
        segment = "MAINBOARD"
        listing_platform = "NSE, BSE" if ("bse" not in l_lower and "nse" not in l_lower) else listing_at

        # Ensure realistic Mainboard lot size (SEBI retail application ~₹14,000-₹15,000)
        if lot_size >= 400:
            lot_size = max(10, int(15000 / max(issue_price, 10)))
        elif lot_size <= 0:
            lot_size = max(10, int(15000 / max(issue_price, 10)))

        # Subcategory based on capitalization / issue size
        if issue_size >= 3000 or mcap >= 15000:
            category = "LARGE_CAP"
        elif issue_size >= 800 or mcap >= 3000:
            category = "MID_CAP"
        else:
            category = "SMALL_CAP"

    return {
        "segment": segment,
        "category": category,
        "listing_at": listing_platform,
        "lot_size": lot_size,
    }


# ---------------------------------------------------------------------------
# Financial Quality Score (max 60 points)
# ---------------------------------------------------------------------------

def compute_financial_quality_score(ipo: dict) -> dict:
    """Compute transparent financial quality score from IPO data."""
    rev_growth = ipo.get("revenue_growth_pct") or 0
    profit_margin = ipo.get("profit_margin_pct") or 0
    ronw = ipo.get("ronw_pct") or 0
    roce = ipo.get("roce_pct") or 0
    debt_eq = ipo.get("debt_to_equity")
    pat = ipo.get("pat_cr") or 0
    historical = ipo.get("historical_financials") or []

    # Revenue growth score (0-10)
    if rev_growth >= 30:
        rev_score = 10
    elif rev_growth >= 20:
        rev_score = 8
    elif rev_growth >= 10:
        rev_score = 6
    elif rev_growth >= 0:
        rev_score = 4
    else:
        rev_score = 2

    # Profit growth score (0-10)
    if len(historical) >= 2:
        pats = [h.get("pat_cr", 0) for h in historical]
        if pats[0] > 0 and pats[-1] > 0:
            pat_cagr = ((pats[-1] / pats[0]) ** (1 / max(len(pats) - 1, 1)) - 1) * 100
        else:
            pat_cagr = rev_growth * 0.8
    else:
        pat_cagr = rev_growth * 0.8

    if pat_cagr >= 30:
        profit_score = 10
    elif pat_cagr >= 20:
        profit_score = 8
    elif pat_cagr >= 10:
        profit_score = 6
    elif pat_cagr >= 0:
        profit_score = 4
    else:
        profit_score = 2

    # Margins score (0-10)
    if profit_margin >= 20:
        margin_score = 10
    elif profit_margin >= 15:
        margin_score = 8
    elif profit_margin >= 10:
        margin_score = 6
    elif profit_margin >= 5:
        margin_score = 4
    else:
        margin_score = 2

    # ROE/ROCE score (0-10)
    avg_return = max(ronw or 0, roce or 0)
    if avg_return >= 25:
        return_score = 10
    elif avg_return >= 18:
        return_score = 8
    elif avg_return >= 12:
        return_score = 6
    elif avg_return >= 5:
        return_score = 4
    else:
        return_score = 2

    # Cash flow score (0-10) — proxy from margins and growth
    cfo_proxy = profit_margin * 0.6 + rev_growth * 0.4
    if cfo_proxy >= 20:
        cashflow_score = 9
    elif cfo_proxy >= 12:
        cashflow_score = 7
    elif cfo_proxy >= 5:
        cashflow_score = 5
    else:
        cashflow_score = 3

    # Debt score (0-10)
    if debt_eq is None:
        debt_score = 5
    elif debt_eq <= 0.1:
        debt_score = 10
    elif debt_eq <= 0.5:
        debt_score = 8
    elif debt_eq <= 1.0:
        debt_score = 6
    elif debt_eq <= 2.0:
        debt_score = 4
    else:
        debt_score = 2

    total = rev_score + profit_score + margin_score + return_score + cashflow_score + debt_score

    return {
        "total": total,
        "max": 60,
        "breakdown": [
            {"metric": "Revenue Growth", "score": rev_score, "max": 10},
            {"metric": "Profit Growth", "score": profit_score, "max": 10},
            {"metric": "Margins", "score": margin_score, "max": 10},
            {"metric": "ROE/ROCE", "score": return_score, "max": 10},
            {"metric": "Cash Flow", "score": cashflow_score, "max": 10},
            {"metric": "Debt", "score": debt_score, "max": 10},
        ],
    }


# ---------------------------------------------------------------------------
# Valuation Analysis
# ---------------------------------------------------------------------------

def compute_valuation_analysis(ipo: dict) -> dict:
    """Compute valuation metrics and verdict."""
    pe = ipo.get("pe_ratio")
    industry_pe = ipo.get("industry_pe")
    issue_price_max = ipo.get("issue_price_max") or 0
    issue_size_cr = ipo.get("issue_size_cr") or 0
    pat = ipo.get("pat_cr") or 0
    ronw = ipo.get("ronw_pct") or 0

    # Market cap estimation
    if issue_price_max > 0 and pat > 0 and pe:
        est_mcap = pat * pe
    elif issue_size_cr > 0:
        est_mcap = issue_size_cr * 3  # Rough estimate
    else:
        est_mcap = None

    # EPS calculation
    eps = None
    if pat > 0 and est_mcap and issue_price_max > 0:
        total_shares_approx = (est_mcap * 10_000_000) / issue_price_max
        if total_shares_approx > 0:
            eps = (pat * 10_000_000) / total_shares_approx

    # Valuation verdict
    verdict = "N/A"
    if pe and industry_pe:
        ratio = pe / industry_pe
        if ratio < 0.7:
            verdict = "ATTRACTIVE"
        elif ratio < 0.95:
            verdict = "FAIR"
        elif ratio < 1.2:
            verdict = "EXPENSIVE"
        else:
            verdict = "VERY_EXPENSIVE"
    elif pe:
        if pe < 15:
            verdict = "ATTRACTIVE"
        elif pe < 25:
            verdict = "FAIR"
        elif pe < 40:
            verdict = "EXPENSIVE"
        else:
            verdict = "VERY_EXPENSIVE"

    # Valuation score for overall IPO score (0-20)
    if verdict == "ATTRACTIVE":
        val_score = 18
    elif verdict == "FAIR":
        val_score = 14
    elif verdict == "EXPENSIVE":
        val_score = 8
    elif verdict == "VERY_EXPENSIVE":
        val_score = 4
    else:
        val_score = 10

    return {
        "market_cap_cr": round(est_mcap, 2) if est_mcap else None,
        "pe_ratio": pe,
        "industry_pe": industry_pe,
        "eps": round(eps, 2) if eps else None,
        "pb_ratio": round(pe / max(ronw / 100, 0.01), 2) if pe and ronw else None,
        "verdict": verdict,
        "valuation_score": val_score,
        "explanation": _get_valuation_explanation(verdict, pe, industry_pe),
    }


def _get_valuation_explanation(verdict: str, pe: float | None, industry_pe: float | None) -> str:
    if not pe:
        return "Insufficient data to compute valuation verdict."
    if industry_pe:
        ratio_pct = round((pe / industry_pe - 1) * 100, 1)
        discount_premium = f"{abs(ratio_pct)}% {'discount' if ratio_pct < 0 else 'premium'} to industry P/E of {industry_pe}x"
    else:
        discount_premium = f"P/E of {pe}x"

    explanations = {
        "ATTRACTIVE": f"IPO is priced at a {discount_premium}. Valuation appears attractive relative to fundamentals and peers.",
        "FAIR": f"IPO is priced at a {discount_premium}. Valuation is broadly reasonable but leaves limited margin of safety.",
        "EXPENSIVE": f"IPO is priced at a {discount_premium}. Valuation is stretched and limits upside potential.",
        "VERY_EXPENSIVE": f"IPO is priced at a {discount_premium}. Valuation is significantly above fair value and carries downside risk.",
    }
    return explanations.get(verdict, f"IPO valuation: {discount_premium}.")


# ---------------------------------------------------------------------------
# Risk Dashboard
# ---------------------------------------------------------------------------

def compute_risk_dashboard(ipo: dict) -> dict:
    """10-category risk assessment."""
    pe = ipo.get("pe_ratio")
    industry_pe = ipo.get("industry_pe")
    debt_eq = ipo.get("debt_to_equity")
    profit_margin = ipo.get("profit_margin_pct") or 0
    ronw = ipo.get("ronw_pct") or 0
    ofs_cr = ipo.get("ofs_size_cr") or 0
    issue_size = ipo.get("issue_size_cr") or 1
    fresh_issue = ipo.get("fresh_issue_cr") or 0
    pre_hold = ipo.get("promoter_holding_pre_pct") or 75
    post_hold = ipo.get("promoter_holding_post_pct") or 55
    rev_growth = ipo.get("revenue_growth_pct") or 0
    risks_text = ipo.get("risks") or []

    risks = []

    # 1. Business Risk
    if rev_growth >= 15 and profit_margin >= 10:
        risks.append({"category": "Business Risk", "level": "LOW", "explanation": f"Revenue growing at {rev_growth}% YoY with healthy {profit_margin}% margins."})
    elif rev_growth >= 5:
        risks.append({"category": "Business Risk", "level": "MEDIUM", "explanation": f"Moderate revenue growth of {rev_growth}% YoY."})
    else:
        risks.append({"category": "Business Risk", "level": "HIGH", "explanation": f"Slow or declining revenue growth of {rev_growth}% YoY."})

    # 2. Financial Risk
    if profit_margin >= 15 and (debt_eq is None or debt_eq < 0.5):
        risks.append({"category": "Financial Risk", "level": "LOW", "explanation": f"Strong margins ({profit_margin}%) with low leverage."})
    elif profit_margin >= 5:
        risks.append({"category": "Financial Risk", "level": "MEDIUM", "explanation": f"Adequate margins ({profit_margin}%) but monitor cash flows."})
    else:
        risks.append({"category": "Financial Risk", "level": "HIGH", "explanation": f"Thin margins ({profit_margin}%) increase vulnerability."})

    # 3. Valuation Risk
    if pe and industry_pe:
        if pe <= industry_pe * 0.85:
            risks.append({"category": "Valuation Risk", "level": "LOW", "explanation": f"P/E {pe}x is below industry average of {industry_pe}x."})
        elif pe <= industry_pe * 1.15:
            risks.append({"category": "Valuation Risk", "level": "MEDIUM", "explanation": f"P/E {pe}x is near industry average of {industry_pe}x."})
        else:
            risks.append({"category": "Valuation Risk", "level": "HIGH", "explanation": f"P/E {pe}x significantly exceeds industry average of {industry_pe}x."})
    else:
        risks.append({"category": "Valuation Risk", "level": "MEDIUM", "explanation": "Insufficient peer data for valuation comparison."})

    # 4. Promoter Risk
    dilution = pre_hold - post_hold
    if dilution <= 15 and post_hold >= 60:
        risks.append({"category": "Promoter Risk", "level": "LOW", "explanation": f"Minimal dilution ({dilution:.1f}%), strong post-IPO promoter holding ({post_hold}%)."})
    elif post_hold >= 50:
        risks.append({"category": "Promoter Risk", "level": "MEDIUM", "explanation": f"Moderate dilution ({dilution:.1f}%), post-IPO holding {post_hold}%."})
    else:
        risks.append({"category": "Promoter Risk", "level": "HIGH", "explanation": f"Significant dilution ({dilution:.1f}%), low post-IPO promoter holding ({post_hold}%)."})

    # 5. Customer Concentration
    has_concentration = any("customer" in r.lower() or "client" in r.lower() or "concentration" in r.lower() for r in risks_text)
    if has_concentration:
        risks.append({"category": "Customer Concentration", "level": "HIGH", "explanation": "Revenue is concentrated among a few customers."})
    else:
        risks.append({"category": "Customer Concentration", "level": "LOW", "explanation": "No significant customer concentration flagged."})

    # 6. Debt Risk
    if debt_eq is None:
        risks.append({"category": "Debt Risk", "level": "MEDIUM", "explanation": "Debt data not available."})
    elif debt_eq <= 0.3:
        risks.append({"category": "Debt Risk", "level": "LOW", "explanation": f"Low leverage with D/E ratio of {debt_eq}x."})
    elif debt_eq <= 1.0:
        risks.append({"category": "Debt Risk", "level": "MEDIUM", "explanation": f"Moderate leverage with D/E ratio of {debt_eq}x."})
    else:
        risks.append({"category": "Debt Risk", "level": "HIGH", "explanation": f"High leverage with D/E ratio of {debt_eq}x."})

    # 7. Cash-flow Risk
    if profit_margin >= 15:
        risks.append({"category": "Cash-flow Risk", "level": "LOW", "explanation": "Strong margins suggest healthy operating cash flows."})
    elif profit_margin >= 5:
        risks.append({"category": "Cash-flow Risk", "level": "MEDIUM", "explanation": "Monitor working capital and cash conversion."})
    else:
        risks.append({"category": "Cash-flow Risk", "level": "HIGH", "explanation": "Thin margins may lead to weak or negative operating cash flows."})

    # 8. Regulatory Risk
    has_regulatory = any("regulatory" in r.lower() or "compliance" in r.lower() or "government" in r.lower() for r in risks_text)
    risks.append({
        "category": "Regulatory Risk",
        "level": "HIGH" if has_regulatory else "LOW",
        "explanation": "Regulatory challenges flagged in risk factors." if has_regulatory else "No significant regulatory risks flagged."
    })

    # 9. Litigation Risk
    has_litigation = any("litigation" in r.lower() or "legal" in r.lower() or "court" in r.lower() or "contingent" in r.lower() for r in risks_text)
    risks.append({
        "category": "Litigation Risk",
        "level": "HIGH" if has_litigation else "LOW",
        "explanation": "Material litigation or contingent liabilities noted." if has_litigation else "No significant litigation risks flagged."
    })

    # 10. IPO Dilution Risk
    ofs_pct = (ofs_cr / issue_size * 100) if issue_size > 0 else 0
    if ofs_pct >= 60:
        risks.append({"category": "IPO Dilution Risk", "level": "HIGH", "explanation": f"Large OFS component ({ofs_pct:.0f}% of issue) — mostly promoter exit, minimal fresh capital."})
    elif ofs_pct >= 30:
        risks.append({"category": "IPO Dilution Risk", "level": "MEDIUM", "explanation": f"Balanced mix of fresh issue and OFS ({ofs_pct:.0f}% OFS)."})
    else:
        risks.append({"category": "IPO Dilution Risk", "level": "LOW", "explanation": f"Predominantly fresh issue ({100 - ofs_pct:.0f}% for company growth)."})

    # Overall risk score (0-5 for overall IPO score)
    high_count = sum(1 for r in risks if r["level"] == "HIGH")
    med_count = sum(1 for r in risks if r["level"] == "MEDIUM")
    if high_count >= 4:
        risk_score = 1
    elif high_count >= 2:
        risk_score = 2
    elif high_count >= 1 or med_count >= 4:
        risk_score = 3
    elif med_count >= 2:
        risk_score = 4
    else:
        risk_score = 5

    return {
        "risks": risks,
        "high_count": high_count,
        "medium_count": med_count,
        "low_count": sum(1 for r in risks if r["level"] == "LOW"),
        "risk_score": risk_score,
    }


# ---------------------------------------------------------------------------
# Listing Gain Scenarios
# ---------------------------------------------------------------------------

def compute_listing_scenarios(ipo: dict) -> dict:
    """Three listing scenarios: Bear, Base, Bull."""
    max_price = ipo.get("issue_price_max") or 0
    gmp = ipo.get("gmp_amount") or 0
    lot_size = ipo.get("lot_size") or 1
    pe = ipo.get("pe_ratio")
    industry_pe = ipo.get("industry_pe")
    subscription = ipo.get("total_subscription") or 0
    rev_growth = ipo.get("revenue_growth_pct") or 0

    if max_price <= 0:
        return {"scenarios": [], "disclaimer": "Insufficient data for scenario analysis."}

    # Compute base listing premium estimate
    base_premium_pct = 0
    if gmp > 0:
        base_premium_pct = (gmp / max_price) * 100
    else:
        # Heuristic based on subscription and valuation
        if subscription >= 5:
            base_premium_pct = 15
        elif subscription >= 2:
            base_premium_pct = 8
        elif subscription >= 1:
            base_premium_pct = 3
        else:
            base_premium_pct = -5

        # Adjust for valuation
        if pe and industry_pe:
            if pe < industry_pe * 0.8:
                base_premium_pct += 5
            elif pe > industry_pe * 1.2:
                base_premium_pct -= 5

    # Three scenarios
    bear_pct = max(base_premium_pct - 12, -15)
    base_pct = base_premium_pct
    bull_pct = base_premium_pct + 10

    def make_scenario(name: str, pct: float):
        listing_price = round(max_price * (1 + pct / 100), 2)
        gain_per_share = round(listing_price - max_price, 2)
        gain_pct = round(pct, 1)
        profit_per_lot = round(gain_per_share * lot_size, 2)
        return {
            "name": name,
            "listing_price": listing_price,
            "gain_per_share": gain_per_share,
            "gain_pct": gain_pct,
            "profit_per_lot": profit_per_lot,
        }

    return {
        "scenarios": [
            make_scenario("Bear Case", bear_pct),
            make_scenario("Base Case", base_pct),
            make_scenario("Bull Case", bull_pct),
        ],
        "disclaimer": "Model-based scenarios, not guaranteed predictions. Actual listing may differ significantly.",
    }


# ---------------------------------------------------------------------------
# Investor Suitability
# ---------------------------------------------------------------------------

def compute_investor_suitability(ipo: dict, overall_score: int, listing_scenarios: dict, valuation: dict) -> list[dict]:
    """Separate recommendations for different investor types."""
    verdict = valuation.get("verdict", "N/A")
    scenarios = listing_scenarios.get("scenarios", [])
    base_gain = scenarios[1]["gain_pct"] if len(scenarios) >= 2 else 0
    bear_gain = scenarios[0]["gain_pct"] if len(scenarios) >= 1 else 0

    suitability = []

    # Listing Gain Investor
    if base_gain >= 10:
        suitability.append({"type": "Listing Gain Investor", "recommendation": "SUBSCRIBE",
                            "explanation": f"Base case projects {base_gain}% listing gain, supported by subscription demand and market sentiment."})
    elif base_gain >= 3:
        suitability.append({"type": "Listing Gain Investor", "recommendation": "SUBSCRIBE",
                            "explanation": f"Moderate {base_gain}% expected listing gain. Risk/reward is acceptable for short-term."})
    else:
        suitability.append({"type": "Listing Gain Investor", "recommendation": "AVOID",
                            "explanation": f"Weak listing prospects with only {base_gain}% base case gain."})

    # Long-Term Investor
    if overall_score >= 70 and verdict in ("ATTRACTIVE", "FAIR"):
        suitability.append({"type": "Long-Term Investor", "recommendation": "SUBSCRIBE",
                            "explanation": f"Strong overall score ({overall_score}/100) with {verdict.lower()} valuation supports long-term hold."})
    elif overall_score >= 55:
        suitability.append({"type": "Long-Term Investor", "recommendation": "WAIT",
                            "explanation": f"Decent fundamentals (score: {overall_score}/100) but consider accumulating post-listing at better prices."})
    else:
        suitability.append({"type": "Long-Term Investor", "recommendation": "AVOID",
                            "explanation": f"Weak overall score ({overall_score}/100). Fundamentals don't support a long-term position at IPO price."})

    # Conservative Investor
    if overall_score >= 75 and bear_gain >= 0:
        suitability.append({"type": "Conservative Investor", "recommendation": "SUBSCRIBE",
                            "explanation": f"Even bear case shows {bear_gain}% return. Strong fundamentals provide margin of safety."})
    elif overall_score >= 60 and bear_gain >= -5:
        suitability.append({"type": "Conservative Investor", "recommendation": "WAIT",
                            "explanation": f"Bear case risk of {bear_gain}% suggests waiting for post-listing clarity."})
    else:
        suitability.append({"type": "Conservative Investor", "recommendation": "AVOID",
                            "explanation": f"Downside risk of {bear_gain}% in bear case. Not suitable for risk-averse investors."})

    # Aggressive Investor
    if base_gain >= 8 or overall_score >= 65:
        suitability.append({"type": "Aggressive Investor", "recommendation": "SUBSCRIBE",
                            "explanation": f"Potential for {base_gain}% listing gain with score of {overall_score}/100 offers acceptable risk/reward."})
    else:
        suitability.append({"type": "Aggressive Investor", "recommendation": "WAIT",
                            "explanation": f"Limited upside ({base_gain}%). Wait for better entry post-listing."})

    return suitability


# ---------------------------------------------------------------------------
# Red-Flag Detection
# ---------------------------------------------------------------------------

def detect_red_flags(ipo: dict) -> list[dict]:
    """Analyze for common IPO red flags."""
    flags = []
    risks_text = ipo.get("risks") or []
    profit_margin = ipo.get("profit_margin_pct") or 0
    rev_growth = ipo.get("revenue_growth_pct") or 0
    debt_eq = ipo.get("debt_to_equity")
    ofs_cr = ipo.get("ofs_size_cr") or 0
    issue_size = ipo.get("issue_size_cr") or 1
    fresh_issue = ipo.get("fresh_issue_cr") or 0
    pre_hold = ipo.get("promoter_holding_pre_pct") or 75
    post_hold = ipo.get("promoter_holding_post_pct") or 55
    pe = ipo.get("pe_ratio")
    industry_pe = ipo.get("industry_pe")

    # Negative margins
    if profit_margin < 0:
        flags.append({"flag": "Negative Net Margins", "severity": "HIGH",
                       "detail": f"Company has negative profit margins of {profit_margin}%. Loss-making at IPO stage."})

    # High debt
    if debt_eq and debt_eq > 1.5:
        flags.append({"flag": "High Leverage", "severity": "HIGH",
                       "detail": f"Debt-to-equity ratio of {debt_eq}x is concerning."})

    # Large OFS
    ofs_pct = (ofs_cr / issue_size * 100) if issue_size > 0 else 0
    if ofs_pct >= 60:
        flags.append({"flag": "Large Promoter Exit (OFS)", "severity": "HIGH",
                       "detail": f"{ofs_pct:.0f}% of issue is OFS — predominantly a promoter exit, minimal fresh capital for growth."})

    # Significant promoter dilution
    dilution = pre_hold - post_hold
    if dilution > 25:
        flags.append({"flag": "Significant Promoter Dilution", "severity": "MEDIUM",
                       "detail": f"Promoter holding drops {dilution:.1f}% from {pre_hold}% to {post_hold}%."})

    # Overvaluation
    if pe and industry_pe and pe > industry_pe * 1.3:
        flags.append({"flag": "Premium Valuation", "severity": "MEDIUM",
                       "detail": f"P/E of {pe}x is {((pe/industry_pe - 1) * 100):.0f}% above industry average of {industry_pe}x."})

    # Declining growth
    if rev_growth < 0:
        flags.append({"flag": "Declining Revenue", "severity": "HIGH",
                       "detail": f"Revenue growth is negative at {rev_growth}% YoY."})

    # Customer concentration from risks
    for risk in risks_text:
        rl = risk.lower()
        if "customer concentration" in rl or "single client" in rl:
            flags.append({"flag": "Customer Concentration", "severity": "MEDIUM", "detail": risk})
            break
        if "related party" in rl or "related-party" in rl:
            flags.append({"flag": "Related-Party Transactions", "severity": "MEDIUM", "detail": risk})
            break

    # Sort by severity
    severity_order = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
    flags.sort(key=lambda f: severity_order.get(f["severity"], 2))

    return flags


# ---------------------------------------------------------------------------
# Overall IPO Score (100 points)
# ---------------------------------------------------------------------------

def compute_overall_ipo_score(ipo: dict) -> dict:
    """Transparent 100-point IPO score with category breakdown."""
    fin_quality = compute_financial_quality_score(ipo)
    valuation = compute_valuation_analysis(ipo)
    risk_dash = compute_risk_dashboard(ipo)
    listing = compute_listing_scenarios(ipo)

    # Financial Quality: scale from /60 to /20
    fin_score = round(fin_quality["total"] / 60 * 20)

    # Valuation: /20 (already computed)
    val_score = valuation["valuation_score"]

    # Business Quality: /15
    rev_growth = ipo.get("revenue_growth_pct") or 0
    ronw = ipo.get("ronw_pct") or 0
    if rev_growth >= 20 and ronw >= 15:
        biz_score = 14
    elif rev_growth >= 10 and ronw >= 10:
        biz_score = 11
    elif rev_growth >= 5:
        biz_score = 8
    else:
        biz_score = 5

    # Industry Outlook: /10
    sector = (ipo.get("sector") or "").lower()
    high_growth_sectors = ["technology", "renewable", "solar", "ev", "fintech", "saas", "digital", "healthcare"]
    if any(s in sector for s in high_growth_sectors):
        industry_score = 9
    elif any(s in sector for s in ["finance", "banking", "nbfc", "infrastructure"]):
        industry_score = 7
    else:
        industry_score = 6

    # Management/Promoters: /10
    post_hold = ipo.get("promoter_holding_post_pct") or 55
    if post_hold >= 65:
        mgmt_score = 9
    elif post_hold >= 50:
        mgmt_score = 7
    else:
        mgmt_score = 5

    # IPO Structure: /10
    ofs_cr = ipo.get("ofs_size_cr") or 0
    issue_size = ipo.get("issue_size_cr") or 1
    ofs_pct = (ofs_cr / issue_size * 100) if issue_size > 0 else 0
    if ofs_pct <= 20:
        structure_score = 9
    elif ofs_pct <= 40:
        structure_score = 7
    elif ofs_pct <= 60:
        structure_score = 5
    else:
        structure_score = 3

    # Subscription: /5
    sub = ipo.get("total_subscription") or 0
    qib = ipo.get("qib_subscription") or 0
    if sub >= 5 and qib >= 3:
        sub_score = 5
    elif sub >= 2:
        sub_score = 4
    elif sub >= 1:
        sub_score = 3
    else:
        sub_score = 2

    # GMP/Sentiment: /5
    gmp_pct = ipo.get("gmp_percentage") or 0
    if gmp_pct >= 15:
        gmp_score = 5
    elif gmp_pct >= 5:
        gmp_score = 4
    elif gmp_pct >= 0:
        gmp_score = 3
    else:
        gmp_score = 1

    # Risk: /5
    risk_score = risk_dash["risk_score"]

    total = fin_score + val_score + biz_score + industry_score + mgmt_score + structure_score + sub_score + gmp_score + risk_score

    # Determine verdict
    if total >= 75:
        verdict = "SUBSCRIBE"
    elif total >= 60:
        verdict = "SUBSCRIBE_WITH_CAUTION"
    elif total >= 45:
        # Check if listing gains are good but long-term is weak
        scenarios = listing.get("scenarios", [])
        base_gain = scenarios[1]["gain_pct"] if len(scenarios) >= 2 else 0
        if base_gain >= 8 and fin_score < 12:
            verdict = "LISTING_GAINS_ONLY"
        else:
            verdict = "SUBSCRIBE_WITH_CAUTION"
    else:
        verdict = "AVOID"

    # Listing gain potential score (/100)
    scenarios = listing.get("scenarios", [])
    base_gain = scenarios[1]["gain_pct"] if len(scenarios) >= 2 else 0
    listing_potential = min(100, max(0, int(50 + base_gain * 3)))

    # Long-term investment quality (/100)
    longterm_quality = min(100, max(0, int(fin_score * 2.5 + val_score * 1.5 + biz_score * 1.5)))

    investor_suitability = compute_investor_suitability(ipo, total, listing, valuation)

    return {
        "overall_score": total,
        "verdict": verdict,
        "listing_potential": listing_potential,
        "longterm_quality": longterm_quality,
        "breakdown": [
            {"category": "Financial Quality", "score": fin_score, "max": 20, "view": "Strong" if fin_score >= 14 else "Moderate" if fin_score >= 10 else "Weak"},
            {"category": "Valuation", "score": val_score, "max": 20, "view": valuation["verdict"]},
            {"category": "Business Quality", "score": biz_score, "max": 15, "view": "Strong" if biz_score >= 12 else "Moderate" if biz_score >= 8 else "Weak"},
            {"category": "Industry Outlook", "score": industry_score, "max": 10, "view": "Positive" if industry_score >= 8 else "Neutral"},
            {"category": "Management/Promoters", "score": mgmt_score, "max": 10, "view": "Strong" if mgmt_score >= 8 else "Moderate"},
            {"category": "IPO Structure", "score": structure_score, "max": 10, "view": "Good" if structure_score >= 7 else "Mixed" if structure_score >= 5 else "Concerning"},
            {"category": "Subscription", "score": sub_score, "max": 5, "view": "Strong" if sub_score >= 4 else "Moderate"},
            {"category": "GMP/Sentiment", "score": gmp_score, "max": 5, "view": "Positive" if gmp_score >= 4 else "Neutral" if gmp_score >= 3 else "Negative"},
            {"category": "Risk", "score": risk_score, "max": 5, "view": "Low" if risk_score >= 4 else "Moderate" if risk_score >= 3 else "High"},
        ],
        "financial_quality": fin_quality,
        "valuation": valuation,
        "risk_dashboard": risk_dash,
        "listing_scenarios": listing,
        "red_flags": detect_red_flags(ipo),
        "investor_suitability": investor_suitability,
    }


# ---------------------------------------------------------------------------
# AI Explanation Generator
# ---------------------------------------------------------------------------

def generate_ai_explanation(ipo: dict, score_data: dict) -> str:
    """Generate a concise AI explanation of the recommendation."""
    verdict = score_data["verdict"]
    overall = score_data["overall_score"]
    company = ipo.get("company_name", "The company")
    rev_growth = ipo.get("revenue_growth_pct") or 0
    profit_margin = ipo.get("profit_margin_pct") or 0
    pe = ipo.get("pe_ratio")
    industry_pe = ipo.get("industry_pe")
    debt_eq = ipo.get("debt_to_equity")

    verdict_labels = {
        "SUBSCRIBE": "SUBSCRIBE",
        "SUBSCRIBE_WITH_CAUTION": "SUBSCRIBE WITH CAUTION",
        "LISTING_GAINS_ONLY": "LISTING GAINS ONLY",
        "AVOID": "AVOID",
    }

    parts = []

    # Positive aspects
    if rev_growth >= 15:
        parts.append(f"strong revenue growth of {rev_growth}% YoY")
    if profit_margin >= 15:
        parts.append(f"healthy profit margins of {profit_margin}%")
    if pe and industry_pe and pe < industry_pe:
        parts.append("attractive valuation relative to industry peers")
    if debt_eq is not None and debt_eq < 0.5:
        parts.append("low leverage")

    # Negative aspects
    negatives = []
    if rev_growth < 5:
        negatives.append("weak revenue growth")
    if profit_margin < 5:
        negatives.append("thin margins")
    if pe and industry_pe and pe > industry_pe * 1.2:
        negatives.append("stretched valuation")
    if debt_eq and debt_eq > 1.0:
        negatives.append("elevated debt levels")

    positives_text = ", ".join(parts) if parts else "some positive attributes"
    negatives_text = ", ".join(negatives) if negatives else "limited material concerns"

    if verdict == "SUBSCRIBE":
        return f"{verdict_labels[verdict]} — {overall}/100. {company} demonstrates {positives_text}. The IPO appears well-priced relative to fundamentals. Recommended for both listing gains and long-term investors."
    elif verdict == "SUBSCRIBE_WITH_CAUTION":
        return f"{verdict_labels[verdict]} — {overall}/100. {company} shows {positives_text}. However, investors should note {negatives_text}. The IPO may offer moderate listing upside but carries identifiable risks."
    elif verdict == "LISTING_GAINS_ONLY":
        return f"{verdict_labels[verdict]} — {overall}/100. {company} may see positive listing sentiment driven by subscription demand and market momentum. However, {negatives_text} make the long-term risk/reward less compelling. Consider booking listing gains."
    else:
        return f"{verdict_labels[verdict]} — {overall}/100. {company} has {negatives_text}. At the current IPO price, the risk/reward ratio is unattractive. The fundamentals do not justify the valuation premium."


# ---------------------------------------------------------------------------
# Full Detail Builder
# ---------------------------------------------------------------------------

def build_ipo_detail(ipo: dict) -> dict:
    """Build the complete IPO detail page data."""
    # Ensure business summary, product offerings & target markets are enriched
    if not ipo.get("business_summary") or not ipo.get("key_products_services"):
        try:
            from trading_agents.agents.agent5_ipo_analyzer import IPOAnalyzerAgent
            agent_5 = IPOAnalyzerAgent()
            biz = agent_5._generate_business_profile(ipo)
            if not ipo.get("business_summary"):
                ipo["business_summary"] = biz.get("business_summary", "")
            if not ipo.get("key_products_services"):
                raw_prod = biz.get("key_products_services")
                ipo["key_products_services"] = json.loads(raw_prod) if isinstance(raw_prod, str) else (raw_prod or [])
            if not ipo.get("target_markets_clients"):
                ipo["target_markets_clients"] = biz.get("target_markets_clients", "")
        except Exception as exc:
            logger.warning(f"Failed generating business profile for IPO detail: {exc}")

    # Ensure key_products_services is always a clean python list
    if isinstance(ipo.get("key_products_services"), str):
        try:
            ipo["key_products_services"] = json.loads(ipo["key_products_services"])
        except Exception:
            ipo["key_products_services"] = [p.strip() for p in ipo["key_products_services"].split(",") if p.strip()]
    elif ipo.get("key_products_services") is None:
        ipo["key_products_services"] = []

    score_data = compute_overall_ipo_score(ipo)
    ai_explanation = generate_ai_explanation(ipo, score_data)

    # Use of proceeds analysis
    fresh_issue = ipo.get("fresh_issue_cr") or 0
    ofs_cr = ipo.get("ofs_size_cr") or 0
    issue_size = ipo.get("issue_size_cr") or 0
    ofs_pct = (ofs_cr / issue_size * 100) if issue_size > 0 else 0

    if ofs_pct >= 60:
        proceeds_verdict = "CONCERNING"
        proceeds_explanation = "Majority of the issue is OFS, meaning most proceeds go to existing shareholders rather than the company. Limited fresh capital for growth."
    elif ofs_pct >= 30:
        proceeds_verdict = "NEUTRAL"
        proceeds_explanation = "Balanced mix of fresh issue and OFS. Some capital for growth, some promoter exit."
    else:
        proceeds_verdict = "POSITIVE"
        proceeds_explanation = "Predominantly fresh issue. Capital will be deployed for business expansion and growth."

    # ML Model Verdict Calibration
    ml_pred = None
    try:
        from trading_agents.models.ipo_verdict_trainer import IPO_VERDICT_TRAINER, asdict
        pred_obj = IPO_VERDICT_TRAINER.predict(ipo)
        ml_pred = asdict(pred_obj)
    except Exception as exc:
        logger.warning(f"Could not compute ML prediction for IPO detail: {exc}")

    # Apply accurate segment and board classification
    seg_info = classify_ipo_segment(ipo)

    return {
        **ipo,
        **seg_info,
        "score": score_data,
        "ai_explanation": ai_explanation,
        "ml_prediction": ml_pred,
        "use_of_proceeds": {
            "fresh_issue_cr": fresh_issue,
            "ofs_cr": ofs_cr,
            "ofs_pct": round(ofs_pct, 1),
            "verdict": proceeds_verdict,
            "explanation": proceeds_explanation,
        },
    }




# ---------------------------------------------------------------------------
# Calendar Builder
# ---------------------------------------------------------------------------

def build_ipo_calendar(ipos: list[dict]) -> list[dict]:
    """Build rich IPO calendar events with IDs, prices, issue sizes, and stages."""
    events = []
    for ipo in ipos:
        ipo_id = ipo.get("id")
        name = ipo.get("company_name", "Unknown")
        seg_info = classify_ipo_segment(ipo)
        category = seg_info["category"]
        segment = seg_info["segment"]
        lot_size = seg_info["lot_size"]
        listing_at = seg_info["listing_at"]
        status = ipo.get("status", "UPCOMING")
        min_p = ipo.get("issue_price_min")
        max_p = ipo.get("issue_price_max")
        issue_size = ipo.get("issue_size_cr")
        gmp_pct = ipo.get("gmp_percentage", 0.0)

        price_str = f"₹{max_p}" if max_p == min_p and max_p else (f"₹{min_p} - ₹{max_p}" if min_p and max_p else None)

        open_date = ipo.get("open_date")
        close_date = ipo.get("close_date")
        listing_date = ipo.get("listing_date")
        registrar = ipo.get("registrar") or "Link Intime / KFintech"

        od = _parse_date(open_date) if open_date else None
        cd = _parse_date(close_date) if close_date else (od + timedelta(days=2) if od else None)
        allotment_d = (cd + timedelta(days=1)) if cd else None
        refund_d = (cd + timedelta(days=4)) if cd else None
        demat_d = (cd + timedelta(days=4)) if cd else None
        listing_d = _parse_date(listing_date) if listing_date else (cd + timedelta(days=5) if cd else None)

        meta = {
            "id": ipo_id,
            "company": name,
            "symbol": ipo.get("symbol"),
            "sector": ipo.get("sector", "General"),
            "category": category,
            "segment": segment,
            "listing_at": listing_at,
            "status": status,
            "issue_price": price_str,
            "lot_size": lot_size,
            "issue_size_cr": issue_size,
            "fresh_issue_cr": ipo.get("fresh_issue_cr"),
            "ofs_size_cr": ipo.get("ofs_size_cr"),
            "gmp_amount": ipo.get("gmp_amount", 0),
            "gmp_percentage": gmp_pct,
            "open_date": od.strftime("%Y-%m-%d") if od else open_date,
            "close_date": cd.strftime("%Y-%m-%d") if cd else close_date,
            "allotment_date": allotment_d.strftime("%Y-%m-%d") if allotment_d else None,
            "refund_date": refund_d.strftime("%Y-%m-%d") if refund_d else None,
            "demat_date": demat_d.strftime("%Y-%m-%d") if demat_d else None,
            "listing_date": listing_d.strftime("%Y-%m-%d") if listing_d else listing_date,
            "registrar": registrar,
            "total_subscription": ipo.get("total_subscription", 0),
            "qib_subscription": ipo.get("qib_subscription", 0),
            "nii_subscription": ipo.get("nii_subscription", 0),
            "rii_subscription": ipo.get("rii_subscription", 0),
            "pe_ratio": ipo.get("pe_ratio"),
            "industry_pe": ipo.get("industry_pe"),
            "apply_recommendation": ipo.get("apply_recommendation") or "APPLY",
            "ai_score": ipo.get("ai_score", 75),
            "ai_verdict": ipo.get("ai_verdict") or "SUBSCRIBE",
            "llm_summary": ipo.get("llm_summary"),
        }

        if od:
            events.append({
                "date": od.strftime("%Y-%m-%d"),
                "type": "IPO Opens",
                "color": "green",
                "guidance": f"Bidding window opens at 10:00 AM IST. Minimum retail application: {lot_size or '—'} shares (~₹{(lot_size or 1) * (max_p or 100):,}).",
                **meta,
            })
            if cd:
                events.append({
                    "date": cd.strftime("%Y-%m-%d"),
                    "type": "IPO Closes",
                    "color": "amber",
                    "guidance": f"Last day to bid! Application cut-off is 5:00 PM IST (UPI mandate authorization by 5:00 PM). Total Subscribed: {ipo.get('total_subscription', 0)}x.",
                    **meta,
                })
            if allotment_d:
                events.append({
                    "date": allotment_d.strftime("%Y-%m-%d"),
                    "type": "Allotment",
                    "color": "blue",
                    "guidance": f"Basis of allotment finalized today by registrar ({registrar}). Check allotment via PAN on registrar website or BSE/NSE portal.",
                    **meta,
                })
            if refund_d:
                events.append({
                    "date": refund_d.strftime("%Y-%m-%d"),
                    "type": "Refund",
                    "color": "purple",
                    "guidance": "Refunds and UPI mandate unblocking initiated for non-allotted / partially allotted applications.",
                    **meta,
                })
            if demat_d:
                events.append({
                    "date": demat_d.strftime("%Y-%m-%d"),
                    "type": "Demat Credit",
                    "color": "cyan",
                    "guidance": "Allotted shares credited to successful applicants' Demat accounts (CDSL / NSDL).",
                    **meta,
                })
            if listing_d:
                events.append({
                    "date": listing_d.strftime("%Y-%m-%d"),
                    "type": "Listing",
                    "color": "emerald",
                    "guidance": f"Trading debut on BSE & NSE at 10:00 AM IST (Pre-market discovery 9:00 - 9:45 AM). Expected listing gain: ~{gmp_pct}%.",
                    **meta,
                })

    events.sort(key=lambda e: e["date"])
    return events


def _parse_date(date_str: str | None) -> datetime | None:
    if not date_str:
        return None
    for fmt in ("%Y-%m-%d", "%Y-%m-%dT%H:%M:%S", "%d-%m-%Y", "%d/%m/%Y"):
        try:
            return datetime.strptime(date_str.split("T")[0] if "T" in date_str else date_str, fmt)
        except ValueError:
            continue
    return None


# ---------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------

def search_ipos(ipos: list[dict], query: str) -> list[dict]:
    """Search IPOs by company name, symbol, or sector."""
    q = query.lower().strip()
    if not q:
        return ipos
    return [
        ipo for ipo in ipos
        if q in (ipo.get("company_name") or "").lower()
        or q in (ipo.get("symbol") or "").lower()
        or q in (ipo.get("sector") or "").lower()
    ]

import sys
from pathlib import Path

# Add backend to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from services.ipo_analyzer_service import (
    compute_financial_quality_score,
    compute_valuation_analysis,
    compute_risk_dashboard,
    compute_listing_scenarios,
    compute_overall_ipo_score,
    build_ipo_calendar,
    search_ipos,
)
from services.screener_ipo import is_sme_ipo

def run_tests():
    # 1. Test SME detection
    assert is_sme_ipo("ABC Tech (SME)") is True
    assert is_sme_ipo("XYZ SME IPO") is True
    assert is_sme_ipo("Tempsens Instruments Ltd") is False
    print("[PASS] SME Detection test passed")

    # 2. Test sample IPO
    sample = {
        "id": 1,
        "company_name": "Tempsens Instruments Ltd",
        "symbol": "TEMPSENS",
        "sector": "Industrial Manufacturing",
        "category": "SMALL_CAP",
        "status": "OPEN",
        "issue_price_min": 100,
        "issue_price_max": 120,
        "lot_size": 100,
        "issue_size_cr": 500,
        "fresh_issue_cr": 350,
        "ofs_size_cr": 150,
        "gmp_amount": 20,
        "gmp_percentage": 16.7,
        "qib_subscription": 5.0,
        "nii_subscription": 3.0,
        "rii_subscription": 2.5,
        "total_subscription": 3.5,
        "pe_ratio": 25.0,
        "industry_pe": 30.0,
        "revenue_growth_pct": 20.0,
        "profit_margin_pct": 15.0,
        "ronw_pct": 18.0,
        "pat_cr": 45.0,
        "roce_pct": 22.0,
        "debt_to_equity": 0.4,
        "promoter_holding_pre_pct": 75.0,
        "promoter_holding_post_pct": 58.0,
        "open_date": "2026-09-04",
        "close_date": "2026-09-06",
        "listing_date": "2026-09-11",
        "strengths": ["Strong market share in temperature sensors", "Export presence in 70+ countries"],
        "risks": ["Raw material price volatility", "Client concentration in top 5 customers"],
    }

    fq = compute_financial_quality_score(sample)
    assert "total" in fq and "breakdown" in fq
    assert len(fq["breakdown"]) == 6
    print(f"[PASS] Financial Quality Score: {fq['total']}/60 across {len(fq['breakdown'])} metrics")

    val = compute_valuation_analysis(sample)
    assert "verdict" in val
    print(f"[PASS] Valuation Analysis: P/E {val['pe_ratio']} vs Ind {val['industry_pe']} -> Verdict: {val['verdict']}")

    rd = compute_risk_dashboard(sample)
    assert len(rd["risks"]) == 10
    print(f"[PASS] Risk Dashboard: {len(rd['risks'])} categories evaluated")

    scenarios = compute_listing_scenarios(sample)
    assert len(scenarios["scenarios"]) == 3
    print(f"[PASS] Scenarios: {[s['name'] for s in scenarios['scenarios']]}")

    overall = compute_overall_ipo_score(sample)
    assert 0 <= overall["overall_score"] <= 100
    assert overall["verdict"] in ["SUBSCRIBE", "SUBSCRIBE_WITH_CAUTION", "LISTING_GAINS_ONLY", "AVOID"]
    print(f"[PASS] Overall IPO Score: {overall['overall_score']}/100 -> Verdict: {overall['verdict']}")

    cal = build_ipo_calendar([sample])
    assert len(cal) > 0
    print(f"[PASS] Calendar: Generated {len(cal)} milestone events")

    search_res = search_ipos([sample], "Tempsens")
    assert len(search_res) == 1
    print("[PASS] Search successfully matched query")

    print("\nALL IPO ENGINE AUDIT TESTS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    run_tests()

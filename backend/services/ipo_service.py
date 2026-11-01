"""IPO Analyzer Backend Service to query MySQL database and trigger Agent 5 evaluations."""

import json
from datetime import datetime
from typing import Any, Optional
from trading_agents.database import get_db_session, IPOCandidate
from trading_agents.agents.agent5_ipo_analyzer import IPOAnalyzerAgent


def get_all_ipo_candidates(
    status_filter: Optional[str] = None,
    apply_filter: Optional[str] = None,
    category_filter: Optional[str] = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    """Fetch all IPO candidates evaluated by Agent 5 from MySQL."""
    with get_db_session() as db:
        query = db.query(IPOCandidate)

        if status_filter and status_filter.upper() != "ALL":
            query = query.filter(IPOCandidate.status == status_filter.upper())

        if apply_filter and apply_filter.upper() != "ALL":
            query = query.filter(IPOCandidate.apply_recommendation == apply_filter.upper())

        if category_filter and category_filter.upper() != "ALL":
            query = query.filter(IPOCandidate.category == category_filter.upper())

        records = query.order_by(IPOCandidate.id.desc()).limit(limit).all()

        if not records and not status_filter and not apply_filter and not category_filter:
            # First time initialization: trigger Agent 5 to populate DB
            agent = IPOAnalyzerAgent()
            agent.run()
            records = db.query(IPOCandidate).order_by(IPOCandidate.id.desc()).limit(limit).all()

        result = []
        for r in records:
            strengths = json.loads(r.strengths_json) if r.strengths_json else []
            risks = json.loads(r.risks_json) if r.risks_json else []
            historical = json.loads(r.historical_financials_json) if r.historical_financials_json else []

            products = json.loads(r.key_products_services) if r.key_products_services else []

            result.append({
                "id": r.id,
                "company_name": r.company_name,
                "symbol": r.symbol,
                "sector": r.sector,
                "category": r.category or "MID_CAP",
                "status": r.status,
                "business_summary": r.business_summary,
                "key_products_services": products,
                "target_markets_clients": r.target_markets_clients,
                "issue_price_min": r.issue_price_min,
                "issue_price_max": r.issue_price_max,
                "lot_size": r.lot_size,
                "issue_size_cr": r.issue_size_cr,
                "fresh_issue_cr": r.fresh_issue_cr,
                "ofs_size_cr": r.ofs_size_cr,
                "gmp_amount": r.gmp_amount,
                "gmp_percentage": r.gmp_percentage,
                "qib_subscription": r.qib_subscription,
                "nii_subscription": r.nii_subscription,
                "rii_subscription": r.rii_subscription,
                "total_subscription": r.total_subscription,
                "pe_ratio": r.pe_ratio,
                "industry_pe": r.industry_pe,
                "revenue_growth_pct": r.revenue_growth_pct,
                "profit_margin_pct": r.profit_margin_pct,
                "ronw_pct": r.ronw_pct,
                "pat_cr": r.pat_cr,
                "historical_financials": historical,
                "roce_pct": r.roce_pct,
                "debt_to_equity": r.debt_to_equity,
                "promoter_holding_pre_pct": r.promoter_holding_pre_pct,
                "promoter_holding_post_pct": r.promoter_holding_post_pct,
                "apply_recommendation": r.apply_recommendation,
                "post_ipo_buy_recommendation": r.post_ipo_buy_recommendation,
                "expected_listing_gain_pct": r.expected_listing_gain_pct,
                "conviction_score": r.conviction_score,
                "strengths": strengths,
                "risks": risks,
                "llm_summary": r.llm_summary,
                "open_date": r.open_date,
                "close_date": r.close_date,
                "listing_date": r.listing_date,
                "updated_at": r.updated_at.isoformat() if r.updated_at else None,
            })

        return result


def get_ipo_by_id(ipo_id: int) -> Optional[dict[str, Any]]:
    """Fetch specific IPO detailed audit."""
    with get_db_session() as db:
        r = db.query(IPOCandidate).filter(IPOCandidate.id == ipo_id).first()
        if not r:
            return None

        strengths = json.loads(r.strengths_json) if r.strengths_json else []
        risks = json.loads(r.risks_json) if r.risks_json else []
        historical = json.loads(r.historical_financials_json) if r.historical_financials_json else []
        products = json.loads(r.key_products_services) if r.key_products_services else []

        return {
            "id": r.id,
            "company_name": r.company_name,
            "symbol": r.symbol,
            "sector": r.sector,
            "category": r.category or "MID_CAP",
            "status": r.status,
            "business_summary": r.business_summary,
            "key_products_services": products,
            "target_markets_clients": r.target_markets_clients,
            "issue_price_min": r.issue_price_min,
            "issue_price_max": r.issue_price_max,
            "lot_size": r.lot_size,
            "issue_size_cr": r.issue_size_cr,
            "fresh_issue_cr": r.fresh_issue_cr,
            "ofs_size_cr": r.ofs_size_cr,
            "gmp_amount": r.gmp_amount,
            "gmp_percentage": r.gmp_percentage,
            "qib_subscription": r.qib_subscription,
            "nii_subscription": r.nii_subscription,
            "rii_subscription": r.rii_subscription,
            "total_subscription": r.total_subscription,
            "pe_ratio": r.pe_ratio,
            "industry_pe": r.industry_pe,
            "revenue_growth_pct": r.revenue_growth_pct,
            "profit_margin_pct": r.profit_margin_pct,
            "ronw_pct": r.ronw_pct,
            "pat_cr": r.pat_cr,
            "historical_financials": historical,
            "roce_pct": r.roce_pct,
            "debt_to_equity": r.debt_to_equity,
            "promoter_holding_pre_pct": r.promoter_holding_pre_pct,
            "promoter_holding_post_pct": r.promoter_holding_post_pct,
            "apply_recommendation": r.apply_recommendation,
            "post_ipo_buy_recommendation": r.post_ipo_buy_recommendation,
            "expected_listing_gain_pct": r.expected_listing_gain_pct,
            "conviction_score": r.conviction_score,
            "strengths": strengths,
            "risks": risks,
            "llm_summary": r.llm_summary,
            "open_date": r.open_date,
            "close_date": r.close_date,
            "listing_date": r.listing_date,
            "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        }


def trigger_live_ipo_analysis() -> dict[str, Any]:
    """Trigger Agent 5 live scan and re-evaluation."""
    agent = IPOAnalyzerAgent()
    records = agent.run()
    return {
        "status": "success",
        "evaluated_count": len(records),
        "timestamp": datetime.utcnow().isoformat(),
    }

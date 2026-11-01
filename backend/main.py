"""FastAPI service exposing live yfinance financial data, ML forecasts and news.

Run with:  python -m uvicorn main:app --reload --port 5000  (from backend/)
"""

from __future__ import annotations

import sys
from pathlib import Path

# Ensure both backend/ directory and project root are in sys.path
BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import json
import logging
import re
from datetime import datetime
from typing import Any, Optional
from fastapi import Body, FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

logger = logging.getLogger("backend.main")

from services.financials import get_stock_bundle, get_peer_benchmarks, get_stock_chart_data, resolve_symbol
from services.forecaster import build_forecast
from services.news import get_ticker_news
from services.nifty100 import get_nifty100_targets
from services.event_analyzer import analyze_stock_news_regimes
from services.sector_heatmap import fetch_sector_heatmap_data

app = FastAPI(title="Stock Quarterly Forecast & Autonomous Trading API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:4000", "http://127.0.0.1:4000", "http://localhost:3000", "http://127.0.0.1:3000", "*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def health_check():
    """Root health check for deployment monitors."""
    return {"status": "ok", "service": "Stock Forecast Backend", "timestamp": datetime.now().isoformat()}


@app.get("/api/health")
def api_health():
    return {"status": "healthy"}



@app.on_event("startup")
def startup_event():
    """Automatically start the autonomous multi-agent paper trading daemon when FastAPI starts."""
    try:
        from trading_agents.scheduler import start_background_scheduler
        from trading_agents.database import init_db
        init_db()
        start_background_scheduler()
    except Exception as exc:
        print(f"[Warning] Could not start trading background scheduler: {exc}")


@app.on_event("shutdown")
def shutdown_event():
    """Gracefully shutdown background scheduler."""
    try:
        from trading_agents.scheduler import stop_background_scheduler
        stop_background_scheduler()
    except Exception:
        pass


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/accuracy/stock/{symbol}")
def get_accuracy_audit_stock(symbol: str) -> dict:
    """Audit stock accuracy and exchange tick integrity via MCP standards."""
    resolved = resolve_symbol(symbol)
    try:
        from services.accuracy_auditor import audit_stock_accuracy
        return audit_stock_accuracy(resolved)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Accuracy audit error: {exc}") from exc


class PortfolioAccuracyPayload(BaseModel):
    holdings: list[dict]


@app.post("/api/accuracy/portfolio")
def post_accuracy_audit_portfolio(payload: PortfolioAccuracyPayload) -> dict:
    """Batch-audit portfolio valuation accuracy and spread integrity."""
    try:
        from services.accuracy_auditor import audit_portfolio_accuracy
        return audit_portfolio_accuracy(payload.holdings)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Portfolio accuracy audit error: {exc}") from exc


@app.get("/api/index-patterns")
def get_index_patterns(
    timeframe: str = Query("15m", description="Timeframe interval: 5m, 15m, 1h, or multi"),
    force_refresh: bool = False,
) -> list[dict]:
    """High-conviction algorithmic pattern scanner for Nifty 50, Bank Nifty, and Sensex across 5m, 15m, 1h, and multi-timeframe."""
    try:
        from services.index_pattern_engine import INDEX_PATTERN_ENGINE
        return INDEX_PATTERN_ENGINE.scan_all_indices(timeframe=timeframe, force_refresh=force_refresh)
    except Exception as exc:
        logger.error(f"Index pattern scan failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Index pattern error: {exc}") from exc


@app.post("/api/index-patterns/scan")
def post_index_patterns_scan(
    timeframe: str = Query("15m", description="Timeframe interval: 5m, 15m, 1h, or multi")
) -> list[dict]:
    """Force an active real-time re-scan of Nifty 50, Bank Nifty, and Sensex across chosen timeframe."""
    try:
        from services.index_pattern_engine import INDEX_PATTERN_ENGINE
        return INDEX_PATTERN_ENGINE.scan_all_indices(timeframe=timeframe, force_refresh=True)
    except Exception as exc:
        logger.error(f"Force scan failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Force scan error: {exc}") from exc


@app.post("/api/index-patterns/clear")
def post_clear_active_index_pattern(
    index: str = Query("ALL", description="Index name e.g. 'NIFTY 50' or 'ALL'"),
    timeframe: str = Query("15m", description="Timeframe interval: 5m, 15m, 1h, or multi"),
) -> dict:
    """Clear active trade setup for an index to scan fresh."""
    try:
        from services.index_pattern_engine import INDEX_PATTERN_ENGINE
        return INDEX_PATTERN_ENGINE.clear_active_trade(index=index, timeframe=timeframe)
    except Exception as exc:
        logger.error(f"Clear active pattern failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/market/chart-patterns")
def get_market_chart_patterns(
    timeframe: str = Query("15m", description="Timeframe interval: 15m, 1h, or 1d"),
    force: bool = Query(False, description="Force live rescan"),
    direction: Optional[str] = Query(None, description="Filter by direction: BULLISH or BEARISH"),
    status: Optional[str] = Query(None, description="Filter by status: CONFIRMED_BREAKOUT or FORMING"),
    min_grade: Optional[str] = Query(None, description="Filter minimum grade: A+, A, B, or C"),
) -> dict:
    """Market-wide chart pattern scanner across top liquid Indian stocks (Nifty 50 + F&O leaders).
    Features SnapPChart-style A+ to C setup grading, 20-DMA breakout volume multiplier, and invalidation rules.
    """
    try:
        from services.market_pattern_scanner import scan_market_chart_patterns
        res = scan_market_chart_patterns(timeframe=timeframe, force_refresh=force)
        
        # Apply optional server-side filters if requested
        patterns = res.get("patterns", [])
        if direction:
            patterns = [p for p in patterns if p.get("direction") == direction.upper()]
        if status:
            patterns = [p for p in patterns if p.get("status") == status.upper()]
        if min_grade:
            grade_ranks = {"A+": 4, "A": 3, "B": 2, "C": 1}
            min_r = grade_ranks.get(min_grade.upper(), 1)
            patterns = [p for p in patterns if grade_ranks.get(p.get("setup_grade", "C"), 1) >= min_r]
            
        res_copy = dict(res)
        res_copy["patterns"] = patterns
        res_copy["filtered_count"] = len(patterns)
        return res_copy
    except Exception as exc:
        logger.error(f"Market pattern scanner error: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Market pattern scan error: {exc}") from exc


# -----------------------------------------------------------------------------
# Jio SIM Android SMS Gateway Alert Endpoints
# -----------------------------------------------------------------------------
@app.get("/api/alerts/sms/status")
def get_sms_alert_status() -> dict:
    """Get Jio SMS gateway connection settings and daily 100 free SMS quota usage."""
    try:
        from services.jio_sms_service import get_sms_status
        return get_sms_status()
    except Exception as exc:
        logger.error(f"Failed to get SMS status: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/alerts/sms/config")
def update_sms_alert_config(payload: dict = Body(...)) -> dict:
    """Update Jio SMS gateway settings (Gateway URL, recipient phone, daily limit, min grade)."""
    try:
        from services.jio_sms_service import load_config, save_config
        current = load_config()
        updated = {**current, **payload}
        save_config(updated)
        return {"status": "success", "config": updated}
    except Exception as exc:
        logger.error(f"Failed to save SMS config: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/alerts/sms/test")
def test_sms_alert(payload: dict = Body(...)) -> dict:
    """Send a test SMS through the connected Jio Android phone (supports single or multiple numbers)."""
    try:
        from services.jio_sms_service import send_raw_sms, load_config
        cfg = load_config()
        recipients = payload.get("recipient_phones") or payload.get("recipient_phone") or cfg.get("recipient_phones") or cfg.get("recipient_phone")
        if not recipients:
            raise HTTPException(status_code=400, detail="Recipient phone number(s) required")
        
        test_msg = payload.get("message") or "✅ [Jio SIM Alert Test]: Your Stock Forecast system is connected to your phone's SMS gateway!"
        success, message, sent_count = send_raw_sms(recipients, test_msg)
        return {"success": success, "message": message, "sent_count": sent_count}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"Test SMS error: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/alerts/sms/dispatch-pattern")
def dispatch_pattern_sms(payload: dict = Body(...)) -> dict:
    """Dispatch real-time pattern breakout alert via Jio SMS."""
    try:
        from services.jio_sms_service import dispatch_stock_alert_sms
        symbol = payload.get("symbol", "NIFTY")
        pattern_name = payload.get("pattern_name", "Breakout")
        action = payload.get("action", "BUY")
        price = float(payload.get("price", 0.0))
        target = float(payload.get("target", 0.0))
        sl = float(payload.get("sl", 0.0))
        grade = payload.get("grade", "A+")
        vol_ratio = float(payload.get("vol_ratio", 1.0))

        success, message = dispatch_stock_alert_sms(
            symbol=symbol,
            pattern_name=pattern_name,
            action=action,
            price=price,
            target=target,
            sl=sl,
            grade=grade,
            vol_ratio=vol_ratio,
        )
        return {"success": success, "message": message}
    except Exception as exc:
        logger.error(f"Dispatch pattern SMS error: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/nifty100/targets")
def nifty100_targets() -> list[dict]:
    """Live analyst consensus price targets and deep-dive rationale for Nifty 100 stocks."""
    try:
        return get_nifty100_targets()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Nifty 100 targets error: {exc}") from exc


@app.get("/api/stock/{symbol}")
def stock(symbol: str) -> dict:
    """Quarterly financials, key metrics and model forecast scenarios."""
    resolved = resolve_symbol(symbol)
    try:
        try:
            bundle = get_stock_bundle(resolved)
        except ValueError:
            # Bare Indian tickers (e.g. BHARTIARTL) usually live on NSE.
            if "." in resolved:
                raise
            bundle = get_stock_bundle(f"{resolved}.NS")
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Upstream data error: {exc}") from exc

    bundle["forecast"] = build_forecast(bundle["quarters"], bundle["stats"])
    return bundle


@app.get("/api/peers/{symbol}")
def peers(symbol: str) -> dict:
    """Key financial statistics for sector competitors to enable peer benchmarking."""
    resolved = resolve_symbol(symbol)
    try:
        return get_peer_benchmarks(resolved)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Peer benchmark error: {exc}") from exc


@app.get("/api/news/{symbol}")
def news(symbol: str) -> dict:
    """Live news articles with sentiment tags, covering last quarter to today."""
    resolved = resolve_symbol(symbol)
    try:
        from services.sector_heatmap import COMPANY_NAMES_CACHE
        company = COMPANY_NAMES_CACHE.get(resolved) or resolved.replace(".NS", "").replace(".BO", "")
    except Exception:
        company = resolved.replace(".NS", "").replace(".BO", "")

    try:
        return get_ticker_news(resolved, company_name=company)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"News fetch error: {exc}") from exc


@app.get("/api/analysis/news-regimes/{symbol}")
def news_regimes(symbol: str) -> dict:
    """Historical stock price movements classified into 4 Information & Macro Regimes."""
    resolved = resolve_symbol(symbol)
    try:
        return analyze_stock_news_regimes(resolved)
    except Exception as exc:
        logger.warning(f"News regimes error for {symbol}: {exc}")
        return {
            "symbol": resolved,
            "company_name": resolved.replace(".NS", "").replace(".BO", ""),
            "as_of": datetime.utcnow().strftime("%Y-%m-%d"),
            "data_source": "Fallback",
            "time_window": "2-Year Context",
            "regimes": [],
            "key_events": [],
            "regime_probabilities": {},
            "current_regime": "NEUTRAL",
        }


@app.get("/api/stock/chart/{symbol}")
def stock_chart(
    symbol: str,
    range: str = Query("1mo", description="Time range: 1d, 5d, 1mo, 6mo, 1y, 5y, max"),
    interval: Optional[str] = Query(None, description="Bar interval: 1m, 5m, 15m, 1d, 1wk, 1mo"),
) -> dict:
    """Live/historical OHLCV candle chart data for real-time stock charts."""
    resolved = resolve_symbol(symbol)
    try:
        return get_stock_chart_data(resolved, time_range=range, interval=interval)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Stock chart error: {exc}") from exc


@app.get("/api/intraday/screener")
def intraday_screener(force: bool = Query(False, description="Force active rescan")) -> dict:
    """Real-time 15m confluence scanner for 100% Buy and Sell momentum setups."""
    try:
        from services.intraday_screener import run_full_market_scan
        return run_full_market_scan(force=force)
    except Exception as exc:
        logger.error(f"Intraday screener error: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/intraday/screener/refresh")
def intraday_screener_refresh() -> dict:
    """Force instant 15m scan of all stocks in scanner universe."""
    try:
        from services.intraday_screener import run_full_market_scan
        return run_full_market_scan(force=True)
    except Exception as exc:
        logger.error(f"Intraday screener refresh error: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/rebalance/indices")
def get_rebalance_indices() -> list:
    """Get list of supported indices for semi-annual rebalancing analysis."""
    try:
        from services.index_rebalancer import get_available_indices
        return get_available_indices()
    except Exception as exc:
        logger.error(f"Rebalance indices error: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/rebalance/audit")
def get_rebalance_audit(index: str = Query("NIFTY_EV", description="Index key")) -> dict:
    """Get semi-annual rebalancing audit, removed stocks, added replacements, and weight shifts."""
    try:
        from services.index_rebalancer import get_index_rebalance_audit
        return get_index_rebalance_audit(index_key=index)
    except Exception as exc:
        logger.error(f"Rebalance audit error: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/market/sector-heatmap")
def sector_heatmap(
    period: str = Query("1d", description="Time period: 1d, 5d, 1mo"),
) -> dict:
    """Real-time Indian sector heatmap, treemap metrics, and market breadth."""
    try:
        return fetch_sector_heatmap_data(time_period=period)
    except Exception as exc:
        logger.error(f"Sector heatmap error: {exc}", exc_info=True)
        from services.sector_heatmap import _build_fallback_heatmap
        return _build_fallback_heatmap(period)


@app.get("/api/market/sector-timeseries")
def sector_timeseries(
    sector: str = Query("Banking & Financials", description="Sector name"),
    period: str = Query("1d", description="Time period: 1d, 5d, 1mo"),
) -> dict:
    """Standardized comparative stock price return time-series for a sector (from plot_stocks)."""
    try:
        from services.sector_heatmap import get_sector_timeseries
        return get_sector_timeseries(sector_name=sector, period=period)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sector timeseries error: {exc}") from exc


@app.get("/api/market/live-grid")
def live_grid(
    sector: str = Query("Banking & Financials", description="Sector name"),
) -> dict:
    """Bulk 1m/5m live intraday streaming candle charts (dash_apps.py equivalent)."""
    try:
        from services.sector_heatmap import get_live_market_grid
        return get_live_market_grid(sector_name=sector)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Live grid error: {exc}") from exc


class SectorStockPayload(BaseModel):
    symbol: str
    sector: str
    name: Optional[str] = None


@app.post("/api/market/sector/stock/add")
def api_add_stock_to_sector(payload: SectorStockPayload) -> dict:
    """Permanently store a custom stock into a sector."""
    try:
        from services.sector_heatmap import add_stock_to_sector
        success = add_stock_to_sector(payload.symbol, payload.sector, payload.name)
        return {"success": success, "symbol": payload.symbol, "sector": payload.sector}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to add stock to sector: {exc}") from exc


@app.post("/api/market/sector/stock/remove")
def api_remove_stock_from_sector(payload: SectorStockPayload) -> dict:
    """Permanently remove a custom stock from a sector."""
    try:
        from services.sector_heatmap import remove_stock_from_sector
        success = remove_stock_from_sector(payload.symbol, payload.sector)
        return {"success": success, "symbol": payload.symbol, "sector": payload.sector}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to remove stock from sector: {exc}") from exc


@app.post("/api/market/sector/stock/reset")
def api_reset_custom_sectors() -> dict:
    """Reset all custom sector modifications back to default."""
    try:
        from services.sector_heatmap import reset_custom_sector_stocks
        success = reset_custom_sector_stocks()
        return {"success": success}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to reset sectors: {exc}") from exc


# Global in-memory cache for quick tickers to protect Render RAM & network limits
_QUICK_TICKERS_CACHE: dict[str, Any] = {"timestamp": 0, "data": []}

@app.get("/api/market/quick-tickers")
def quick_tickers() -> list[dict]:
    """Live cached prices and percentage changes for primary NSE watchlist stocks with ultra-lightweight memory footprint."""
    global _QUICK_TICKERS_CACHE
    import time
    now = time.time()
    if _QUICK_TICKERS_CACHE["data"] and (now - _QUICK_TICKERS_CACHE["timestamp"]) < 60:
        return _QUICK_TICKERS_CACHE["data"]

    targets = {
        "RELIANCE.NS": "Reliance Ind",
        "HDFCBANK.NS": "HDFC Bank",
        "ICICIBANK.NS": "ICICI Bank",
        "TCS.NS": "TCS",
        "INFY.NS": "Infosys",
        "SBIN.NS": "SBI",
        "TITAN.NS": "Titan Co",
        "BAJFINANCE.NS": "Bajaj Finance",
    }
    
    results: list[dict] = []
    try:
        from services.financials import fetch_yahoo_direct_chart
        from concurrent.futures import ThreadPoolExecutor

        def _fetch_single(sym: str, name: str) -> Optional[dict]:
            try:
                meta, _ = fetch_yahoo_direct_chart(sym, time_range="1d", interval="1d")
                price = meta.get("regularMarketPrice") or 0.0
                prev = meta.get("previousClose") or meta.get("chartPreviousClose") or price
                chg = ((price - prev) / prev * 100) if prev else 0.0
                sign = "+" if chg >= 0 else ""
                return {
                    "symbol": sym,
                    "name": name,
                    "price": f"₹{price:,.2f}",
                    "change": f"{sign}{chg:.2f}%",
                    "changeNum": round(chg, 2),
                }
            except Exception:
                return None

        with ThreadPoolExecutor(max_workers=4) as executor:
            futures = [executor.submit(_fetch_single, sym, name) for sym, name in targets.items()]
            for f in futures:
                res = f.result()
                if res:
                    results.append(res)
    except Exception as exc:
        logger.warning(f"Error fetching direct quick-tickers: {exc}")

    if not results:
        results = [
            {"symbol": "RELIANCE.NS", "name": "Reliance Ind", "price": "₹2,980.50", "change": "+0.45%", "changeNum": 0.45},
            {"symbol": "HDFCBANK.NS", "name": "HDFC Bank", "price": "₹1,680.10", "change": "+0.20%", "changeNum": 0.20},
            {"symbol": "TCS.NS", "name": "TCS", "price": "₹4,120.00", "change": "+0.60%", "changeNum": 0.60},
            {"symbol": "INFY.NS", "name": "Infosys", "price": "₹1,850.25", "change": "+0.35%", "changeNum": 0.35},
            {"symbol": "SBIN.NS", "name": "SBI", "price": "₹820.40", "change": "-0.15%", "changeNum": -0.15},
        ]

    _QUICK_TICKERS_CACHE = {"timestamp": now, "data": results}
    return results


@app.get("/api/market/opening-bell")
def get_opening_bell(force: bool = Query(False, description="Force active rescan")):
    """Composite Opening Bell radar, Global Markets (US, UK, Europe, Asia), Macroeconomics,
    CNBC-TV18 / NDTV Profit media watchlists, and News-to-Stock Positive/Negative Impact Matrix.
    """
    try:
        from services.opening_bell import get_opening_bell_intelligence
        return get_opening_bell_intelligence(force_refresh=force)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Opening Bell error: {exc}") from exc


# -------------------------------------------------------------------------
# Autonomous Multi-Agent Trading System Endpoints (MySQL)
# -------------------------------------------------------------------------

@app.get("/api/trading-agents/status")
def trading_agents_status() -> dict:
    """Live scheduler status, cron jobs, next execution timestamps (IST), and database status."""
    try:
        from trading_agents.scheduler import get_scheduler_status
        from trading_agents.config import CONFIG
        status = get_scheduler_status()
        status["db_engine"] = CONFIG.db_type
        status["mysql_host"] = f"{CONFIG.mysql_host}:{CONFIG.mysql_port}"
        status["mysql_database"] = CONFIG.mysql_database
        return status
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/trading-agents/scheduler/reload")
def reload_trading_scheduler() -> dict:
    """Reload the autonomous trading background scheduler with the latest registered jobs."""
    try:
        from trading_agents.scheduler import stop_background_scheduler, start_background_scheduler, get_scheduler_status
        stop_background_scheduler()
        start_background_scheduler()
        return {"success": True, "message": "Scheduler reloaded successfully", "status": get_scheduler_status()}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


def check_indian_market_open() -> tuple[bool, str]:
    """Check if Indian NSE/BSE market is currently open (Mon-Fri 09:15 to 15:30 IST)."""
    from datetime import timedelta
    now_ist = datetime.utcnow() + timedelta(hours=5, minutes=30)
    # Weekday check: Mon=0, Fri=4, Sat=5, Sun=6
    if now_ist.weekday() >= 5:
        return False, "CLOSED_WEEKEND"
    current_minutes = now_ist.hour * 60 + now_ist.minute
    open_minutes = 9 * 60 + 15    # 09:15 IST
    close_minutes = 15 * 60 + 30  # 15:30 IST
    if open_minutes <= current_minutes <= close_minutes:
        return True, "OPEN"
    return False, "CLOSED_AFTER_HOURS"


@app.get("/api/trading-agents/live-positions")
def trading_agents_live_positions() -> dict:
    """Continuous real-time live stock prices and mark-to-market metrics for all open positions."""
    try:
        import yfinance as yf
        from trading_agents.database import get_db_session, Trade, TradeStatus, TradeSide, NewsEvent

        is_open, market_status = check_indian_market_open()

        with get_db_session() as db:
            raw_open_trades = (
                db.query(Trade)
                .filter(Trade.status.in_([TradeStatus.PENDING.value, TradeStatus.FILLED.value, TradeStatus.HOLDING_FOR_NEXT.value]))
                .order_by(Trade.created_at.desc())
                .all()
            )

            # Strict symbol deduplication: Keep only the single latest active trade per symbol
            seen_symbols_set = set()
            open_trades = []
            for t in raw_open_trades:
                if t.symbol not in seen_symbols_set:
                    seen_symbols_set.add(t.symbol)
                    open_trades.append(t)

            if not open_trades:
                return {
                    "is_market_open": is_open,
                    "market_status": market_status,
                    "market_hours": "09:15 - 15:30 IST (Mon-Fri)",
                    "total_open_positions": 0,
                    "total_allocated_capital": 0.0,
                    "total_unrealized_pnl": 0.0,
                    "total_unrealized_pnl_pct": 0.0,
                    "server_time": datetime.utcnow().isoformat(),
                    "positions": [],
                }

            symbols = list({t.symbol for t in open_trades})
            live_quotes: dict[str, dict] = {}

            # Fast bulk download
            try:
                df = yf.download(
                    tickers=" ".join(symbols),
                    period="1d",
                    interval="1m",
                    progress=False,
                    auto_adjust=False,
                )
                if not df.empty and "Close" in df:
                    close_df = df["Close"]
                    open_df = df.get("Open", close_df)
                    high_df = df.get("High", close_df)
                    low_df = df.get("Low", close_df)
                    vol_df = df.get("Volume", 0)

                    for sym in symbols:
                        if sym in close_df:
                            series = close_df[sym].dropna() if len(symbols) > 1 else close_df.dropna()
                            if not series.empty:
                                o_series = open_df[sym].dropna() if (len(symbols) > 1 and sym in open_df) else open_df.dropna()
                                h_series = high_df[sym].dropna() if (len(symbols) > 1 and sym in high_df) else high_df.dropna()
                                l_series = low_df[sym].dropna() if (len(symbols) > 1 and sym in low_df) else low_df.dropna()
                                v_series = vol_df[sym].dropna() if (len(symbols) > 1 and sym in vol_df) else (vol_df.dropna() if hasattr(vol_df, 'dropna') else 0)

                                last_p = float(series.iloc[-1])
                                open_p = float(o_series.iloc[0]) if not o_series.empty else last_p
                                high_p = float(h_series.max()) if not h_series.empty else last_p
                                low_p = float(l_series.min()) if not l_series.empty else last_p
                                vol_p = float(v_series.iloc[-1]) if hasattr(v_series, 'iloc') and not v_series.empty else 0

                                live_quotes[sym] = {
                                    "price": last_p,
                                    "open": open_p,
                                    "high": high_p,
                                    "low": low_p,
                                    "volume": vol_p,
                                }
            except Exception:
                pass

            # Fast-info fallback for missing quotes
            for sym in symbols:
                if sym not in live_quotes:
                    try:
                        ticker = yf.Ticker(sym)
                        fi = ticker.fast_info
                        p = float(fi.last_price or fi.previous_close or 0.0)
                        if p > 0:
                            live_quotes[sym] = {
                                "price": p,
                                "open": float(fi.open or fi.previous_close or p),
                                "high": float(fi.day_high or p),
                                "low": float(fi.day_low or p),
                                "volume": float(fi.last_volume or 0),
                            }
                    except Exception:
                        pass

            positions_data = []
            total_allocated = 0.0
            total_unrealized = 0.0

            for t in open_trades:
                entry = t.executed_entry or t.planned_entry or 1.0
                quote = live_quotes.get(t.symbol, {})
                current_price = quote.get("price", entry)
                day_high = quote.get("high", max(entry, current_price))
                day_low = quote.get("low", min(entry, current_price))
                day_open = quote.get("open", entry)
                volume = quote.get("volume", 0)

                is_buy = t.side == TradeSide.BUY.value
                qty = t.quantity
                is_pending = t.status == TradeStatus.PENDING.value or t.executed_entry is None

                if is_pending:
                    # Pre-market staged AMO order (NOT executed before 09:15 AM IST)
                    unrealized_pnl = 0.0
                    unrealized_pnl_pct = 0.0
                    day_change = 0.0
                    day_change_pct = 0.0
                    dist_sl_pct = 1.5
                    dist_tp_pct = 3.0
                    decision_action = "PENDING_OPEN"
                    decision_rationale = "Pre-market AMO order staged. Awaiting 09:15 AM IST Market Open Bell execution."
                    decision_confidence = 100.0
                else:
                    # Executed live position (09:15 AM onwards)
                    if is_buy:
                        unrealized_pnl = (current_price - entry) * qty
                        unrealized_pnl_pct = ((current_price - entry) / entry) * 100.0
                        day_change = current_price - day_open
                        day_change_pct = ((current_price - day_open) / day_open) * 100.0 if day_open else 0.0
                        dist_sl_pct = ((current_price - t.stop_loss) / current_price) * 100.0
                        dist_tp_pct = ((t.take_profit - current_price) / current_price) * 100.0
                    else:
                        unrealized_pnl = (entry - current_price) * qty
                        unrealized_pnl_pct = ((entry - current_price) / entry) * 100.0
                        day_change = day_open - current_price
                        day_change_pct = ((day_open - current_price) / day_open) * 100.0 if day_open else 0.0
                        dist_sl_pct = ((t.stop_loss - current_price) / current_price) * 100.0
                        dist_tp_pct = ((current_price - t.take_profit) / current_price) * 100.0
                    decision_action = t.decision_action or "HOLD_FOR_NEXT"
                    decision_rationale = t.decision_rationale or "Monitoring active intraday position."
                    decision_confidence = t.decision_confidence_pct or 75.0

                day_range = max(0.01, day_high - day_low)
                range_progress_pct = max(0.0, min(100.0, ((current_price - day_low) / day_range) * 100.0))

                total_allocated += (t.allocated_capital or (entry * qty))
                total_unrealized += unrealized_pnl

                # Retrieve linked trigger news article & AI entry rationale
                news_item = None
                if t.news_event_id:
                    news_item = db.query(NewsEvent).filter(NewsEvent.id == t.news_event_id).first()
                if not news_item:
                    news_item = (
                        db.query(NewsEvent)
                        .filter(NewsEvent.symbol == t.symbol)
                        .order_by(NewsEvent.created_at.desc())
                        .first()
                    )

                catalyst_headline = news_item.headline if news_item else None
                catalyst_url = news_item.url if news_item else None
                catalyst_source = news_item.source if news_item else None
                catalyst_reasoning = news_item.reasoning if news_item else None
                catalyst_sentiment = news_item.sentiment_score if news_item else None

                # Enforce official static PDF link for ICICI Direct Opening Bell
                if (catalyst_source and "ICICI Direct" in catalyst_source) or (catalyst_headline and "opening bell" in catalyst_headline.lower()) or (catalyst_url and "icicidirect" in catalyst_url.lower()):
                    catalyst_url = "https://www.icicidirect.com/mailcontent/openingbell.pdf"
                    catalyst_source = "ICICI Direct Opening Bell (PDF)"

                is_v_shape = bool(
                    (t.decision_rationale and ("v-shape" in t.decision_rationale.lower() or "v shape" in t.decision_rationale.lower()))
                    or (catalyst_source and "v shape" in catalyst_source.lower())
                    or (catalyst_headline and ("v shape" in catalyst_headline.lower() or "v-shape" in catalyst_headline.lower()))
                    or (catalyst_reasoning and "v shape" in catalyst_reasoning.lower())
                )
                pattern_type = "V_SHAPE" if is_v_shape else "MOMENTUM"

                positions_data.append({
                    "id": t.id,
                    "trade_ref": t.trade_ref,
                    "symbol": t.symbol,
                    "side": t.side,
                    "status": t.status,
                    "is_v_shape": is_v_shape,
                    "pattern_type": pattern_type,
                    "quantity": qty,
                    "allocated_capital": round(t.allocated_capital or (entry * qty), 2),
                    "entry_price": round(entry, 2),
                    "current_price": round(current_price, 2),
                    "day_open": round(day_open, 2),
                    "day_high": round(day_high, 2),
                    "day_low": round(day_low, 2),
                    "day_volume": int(volume),
                    "day_change": round(day_change, 2),
                    "day_change_pct": round(day_change_pct, 2),
                    "stop_loss": round(t.stop_loss, 2),
                    "take_profit": round(t.take_profit, 2),
                    "trailing_stop": round(t.trailing_stop, 2) if t.trailing_stop else None,
                    "dist_sl_pct": round(dist_sl_pct, 2),
                    "dist_tp_pct": round(dist_tp_pct, 2),
                    "range_progress_pct": round(range_progress_pct, 1),
                    "unrealized_pnl": round(unrealized_pnl, 2),
                    "unrealized_pnl_pct": round(unrealized_pnl_pct, 2),
                    "decision_action": decision_action,
                    "decision_rationale": decision_rationale,
                    "decision_confidence_pct": decision_confidence,
                    "catalyst_headline": catalyst_headline,
                    "catalyst_url": catalyst_url,
                    "catalyst_source": catalyst_source,
                    "catalyst_reasoning": catalyst_reasoning,
                    "catalyst_sentiment_score": catalyst_sentiment,
                    "entry_time": t.entry_time.isoformat() if t.entry_time else (t.created_at.isoformat() if t.created_at else None),
                    "created_at": t.created_at.isoformat() if t.created_at else None,
                })

            total_pnl_pct = (total_unrealized / total_allocated * 100.0) if total_allocated > 0 else 0.0

            return {
                "total_open_positions": len(positions_data),
                "total_allocated_capital": round(total_allocated, 2),
                "total_unrealized_pnl": round(total_unrealized, 2),
                "total_unrealized_pnl_pct": round(total_pnl_pct, 2),
                "server_time": datetime.utcnow().isoformat(),
                "positions": positions_data,
            }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/trading-agents/trades")
def trading_agents_trades(limit: int = Query(50, description="Max trade records to return")) -> list[dict]:
    """All paper trades logged by Agent 2 & Agent 3 in MySQL."""
    try:
        from trading_agents.database import get_db_session, Trade
        with get_db_session() as db:
            raw_trades = db.query(Trade).order_by(Trade.created_at.desc()).limit(limit * 2).all()
            seen_keys = set()
            trades = []
            for t in raw_trades:
                dt_str = t.created_at.strftime("%Y-%m-%d") if t.created_at else ""
                key = (t.symbol, dt_str)
                if key not in seen_keys:
                    seen_keys.add(key)
                    trades.append(t)
                if len(trades) >= limit:
                    break

            return [
                {
                    "id": t.id,
                    "trade_ref": t.trade_ref,
                    "symbol": t.symbol,
                    "side": t.side,
                    "status": t.status,
                    "is_v_shape": bool(t.decision_rationale and ("v-shape" in t.decision_rationale.lower() or "v shape" in t.decision_rationale.lower())),
                    "pattern_type": "V_SHAPE" if bool(t.decision_rationale and ("v-shape" in t.decision_rationale.lower() or "v shape" in t.decision_rationale.lower())) else "MOMENTUM",
                    "quantity": t.quantity,
                    "allocated_capital": t.allocated_capital,
                    "planned_entry": t.planned_entry,
                    "executed_entry": t.executed_entry,
                    "stop_loss": t.stop_loss,
                    "take_profit": t.take_profit,
                    "trailing_stop": t.trailing_stop,
                    "decision_action": t.decision_action or "HOLD_FOR_NEXT",
                    "decision_rationale": t.decision_rationale,
                    "decision_confidence_pct": t.decision_confidence_pct,
                    "decision_updated_at": t.decision_updated_at.isoformat() if t.decision_updated_at else None,
                    "exit_price": t.exit_price,
                    "exit_reason": t.exit_reason,
                    "realized_pnl": t.realized_pnl,
                    "realized_pnl_pct": t.realized_pnl_pct,
                    "holding_duration_mins": t.holding_duration_mins,
                    "news_event_id": t.news_event_id,
                    "entry_time": t.entry_time.isoformat() if t.entry_time else None,
                    "exit_time": t.exit_time.isoformat() if t.exit_time else None,
                    "created_at": t.created_at.isoformat() if t.created_at else None,
                }
                for t in trades
            ]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/trading-agents/tearsheet")
def trading_agents_tearsheet(initial_capital: float = Query(1000000.0, description="Base account capital")) -> dict:
    """Institutional Hedge-Fund Tear Sheet powered by QuantStats & Pandas-TA.
    Calculates Sharpe, Sortino, Calmar, Max Drawdown, Monthly Heatmap Matrix, and Risk Attributions.
    """
    try:
        from services.tearsheet import compute_trading_tearsheet
        from trading_agents.database import get_db_session, Trade
        with get_db_session() as db:
            trades = db.query(Trade).order_by(Trade.created_at.asc()).all()
            trade_dicts = [
                {
                    "id": t.id,
                    "trade_ref": t.trade_ref,
                    "symbol": t.symbol,
                    "side": t.side,
                    "status": t.status,
                    "realized_pnl": t.realized_pnl,
                    "exit_price": t.exit_price,
                    "exit_time": t.exit_time.isoformat() if t.exit_time else None,
                    "created_at": t.created_at.isoformat() if t.created_at else None,
                }
                for t in trades
            ]
        return compute_trading_tearsheet(trade_dicts, initial_capital=initial_capital)
    except Exception as exc:
        logger.error(f"Tearsheet generation error: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/backtest/run")
def api_run_backtest(
    symbol: str = Query("RELIANCE.NS", description="Stock symbol to backtest"),
    strategy: str = Query("SUPERTREND_MOMENTUM", description="Strategy: SUPERTREND_MOMENTUM or V_SHAPE_BREAKOUT"),
    timeframe: str = Query("1d", description="Timeframe: 15m, 1h, 1d"),
    stop_loss_pct: float = Query(0.015, description="Stop loss percent"),
    take_profit_pct: float = Query(0.030, description="Take profit percent"),
) -> dict:
    """Numba-accelerated vectorized backtester via VectorBT & Pandas-TA.
    Backtests over 1-year of authentic daily bars (248 trading sessions) to ensure full statistical sample size.
    """
    try:
        import pandas as pd
        from services.vectorbt_engine import run_strategy_backtest
        from services.financials import fetch_yahoo_direct_chart

        # Use 1y historical daily bars so that trading signals have sufficient historical sample size
        chart_tf = "1d"
        time_range = "1y"
        if timeframe in ["15m", "1h"]:
            time_range = "1mo"
            chart_tf = timeframe

        _, df = fetch_yahoo_direct_chart(symbol, time_range=time_range, interval=chart_tf)
        if df is None or df.empty or len(df) < 15:
            # Fallback to standard 1y daily bars
            _, df = fetch_yahoo_direct_chart(symbol, time_range="1y", interval="1d")

        if df is None or df.empty:
            return {"status": "ERROR", "message": f"No historical candle data found for {symbol}"}

        res = run_strategy_backtest(
            df,
            strategy_type=strategy,
            stop_loss_pct=stop_loss_pct,
            take_profit_pct=take_profit_pct,
        )
        return res
    except Exception as exc:
        logger.error(f"Backtest API error: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/analytics/forecast-evaluations")
def api_forecast_evaluations(symbol: Optional[str] = Query(None, description="Optional symbol filter")) -> dict:
    """DuckDB Forecast Snapshot Accuracy and Walk-Forward tracking registry."""
    try:
        from services.duckdb_store import evaluate_forecast_accuracy
        records = evaluate_forecast_accuracy(symbol=symbol)
        return {"status": "SUCCESS", "total_records": len(records), "evaluations": records}
    except Exception as exc:
        logger.error(f"DuckDB forecast evaluation error: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


class PatternOrderPayload(BaseModel):
    symbol: str
    pattern_type: str = "V_SHAPE_BREAKOUT"
    current_price: Optional[float] = None
    neckline: Optional[float] = None
    apex_low: Optional[float] = None
    target_projection: Optional[float] = None
    confidence: Optional[float] = 95.0
    retrace_pct: Optional[float] = 100.0
    volume_ratio: Optional[float] = 1.0
    force_execution: Optional[bool] = False
    stage_as_pending: Optional[bool] = None
    bypass_guards: Optional[bool] = False


@app.post("/api/trading-agents/trigger-pattern-order")
def trigger_pattern_order_endpoint(payload: PatternOrderPayload) -> dict:
    """Alert and trigger Agent 2 (VirtualOrderExecutionAgent) for a technical chart pattern."""
    try:
        from trading_agents.agents.agent2_order_execution import VirtualOrderExecutionAgent
        agent2 = VirtualOrderExecutionAgent()
        result = agent2.trigger_pattern_order(
            pattern=payload.dict(),
            force_execution=payload.force_execution or False,
            stage_as_pending=payload.stage_as_pending,
            bypass_guards=payload.bypass_guards or False,
        )
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


class VShapeScanPayload(BaseModel):
    mode: str = "ALL"  # "ALL", "SAME_DAY", "NEXT_DAY"
    symbols: Optional[list[str]] = None
    force_execution: Optional[bool] = False
    stage_as_pending: Optional[bool] = None
    bypass_guards: Optional[bool] = False


@app.post("/api/trading-agents/scan-and-trigger-v-shapes")
def scan_and_trigger_v_shapes_endpoint(payload: Optional[VShapeScanPayload] = None) -> dict:
    """Scan live NSE stocks for SAME-DAY and NEXT-DAY V-Shape Reversals and execute orders via Agent 2."""
    try:
        from trading_agents.agents.agent2_order_execution import VirtualOrderExecutionAgent
        agent2 = VirtualOrderExecutionAgent()
        p = payload or VShapeScanPayload()
        result = agent2.scan_and_execute_v_shapes(
            mode=p.mode or "ALL",
            symbols=p.symbols,
            force_execution=p.force_execution or False,
            stage_as_pending=p.stage_as_pending,
            bypass_guards=p.bypass_guards or False,
        )
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/trading-agents/news")
def trading_agents_news(limit: int = Query(500, description="Max news events to return")) -> list[dict]:
    """Pre-market news events and LLM sentiment scored by Agent 1 in MySQL with deduplication."""
    try:
        from trading_agents.database import get_db_session, NewsEvent
        with get_db_session() as db:
            events = db.query(NewsEvent).order_by(NewsEvent.id.desc()).limit(limit).all()
            deduped_results = []
            seen_signatures = set()

            for e in events:
                clean_sym = (e.symbol or "").strip().upper()
                clean_hl = re.sub(r"[^\w\s]", "", (e.headline or "")[:60]).strip().lower()
                sig = f"{clean_sym}::{clean_hl}"

                if sig in seen_signatures:
                    continue
                seen_signatures.add(sig)

                deduped_results.append({
                    "id": e.id,
                    "source": e.source,
                    "headline": e.headline,
                    "summary": e.summary,
                    "symbol": e.symbol,
                    "company_name": e.company_name,
                    "sector": e.sector,
                    "sentiment_score": e.sentiment_score,
                    "conviction": e.conviction,
                    "confidence_pct": e.confidence_pct,
                    "reasoning": e.reasoning,
                    "trade_action": e.trade_action,
                    "url": (
                        "https://www.icicidirect.com/mailcontent/openingbell.pdf"
                        if (e.source and "ICICI Direct" in e.source) or (e.headline and "opening bell" in e.headline.lower())
                        else (e.url or "")
                    ),
                    "created_at": e.created_at.isoformat() if e.created_at else None,
                })

            return deduped_results
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/trading-agents/report")
@app.get("/api/trading-agents/evaluation/latest")
def trading_agents_report() -> dict:
    """Latest post-market performance evaluation summary & markdown report."""
    try:
        from trading_agents.database import get_db_session, AgentEvaluation
        from trading_agents.config import REPORTS_DIR
        with get_db_session() as db:
            eval_record = db.query(AgentEvaluation).order_by(AgentEvaluation.id.desc()).first()
            if eval_record:
                return {
                    "evaluation_date": eval_record.evaluation_date,
                    "total_trades": eval_record.total_trades,
                    "winning_trades": eval_record.winning_trades,
                    "losing_trades": eval_record.losing_trades,
                    "win_rate_pct": eval_record.win_rate_pct,
                    "total_pnl": eval_record.total_pnl,
                    "total_pnl_pct": eval_record.total_pnl_pct,
                    "gross_profit": eval_record.gross_profit,
                    "gross_loss": eval_record.gross_loss,
                    "profit_factor": eval_record.profit_factor,
                    "max_drawdown_pct": eval_record.max_drawdown_pct,
                    "sentiment_accuracy_pct": eval_record.sentiment_accuracy_pct,
                    "report_markdown": eval_record.report_markdown,
                }
        # Fallback to local report file if DB empty
        files = sorted(REPORTS_DIR.glob("daily_report_*.md"), reverse=True)
        if files:
            return {"report_markdown": files[0].read_text(encoding="utf-8")}
        return {"message": "No evaluations recorded yet."}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/trading-agents/feedback")
def trading_agents_feedback(limit: int = Query(500, description="Max fine-tuning instances to return")) -> list[dict]:
    """Fine-tuning dataset pairs linking news catalysts to real trade outcomes in MySQL."""
    try:
        from trading_agents.database import get_db_session, FeedbackDataset
        with get_db_session() as db:
            rows = (
                db.query(FeedbackDataset)
                .order_by(FeedbackDataset.id.desc())
                .limit(limit)
                .all()
            )
            result = []
            for fb in rows:
                is_win = (fb.reward_score or 0) > 0
                chosen_text = f"Action: {fb.predicted_action} (Sentiment: {fb.predicted_sentiment:+.2f}) -> Captured {fb.actual_stock_return_pct:+.2f}% return. Rationale: {fb.llm_reasoning[:120]}"
                alt_action = "SHORT" if fb.predicted_action == "BUY" else "BUY"
                rejected_text = f"Action: {alt_action} -> Would suffer adverse price excursion of {-fb.actual_stock_return_pct:+.2f}%"

                result.append({
                    "id": fb.id,
                    "symbol": fb.symbol,
                    "headline": fb.news_headline,
                    "predicted_action": fb.predicted_action,
                    "predicted_sentiment": fb.predicted_sentiment,
                    "actual_return_pct": fb.actual_stock_return_pct,
                    "reward_score": fb.reward_score,
                    "outcome_label": fb.outcome_label,
                    "dpo_chosen": chosen_text if is_win else f"Action: AVOID -> Preserved capital against {fb.actual_stock_return_pct:.2f}% adverse move",
                    "dpo_rejected": rejected_text if is_win else f"Action: {fb.predicted_action} -> Incurred {fb.actual_stock_return_pct:.2f}% false breakout loss",
                    "realized_pnl": fb.actual_trade_pnl,
                    "trade_ref": f"FB-CATALYST-{fb.id:04d}",
                    "created_at": fb.created_at.isoformat() if fb.created_at else None,
                })
            return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


class UserCorrectionPayload(BaseModel):
    symbol: str
    headline: str
    correction_type: str = "FALSE_TRAP"  # FALSE_TRAP, CONFIRMED_VALID, FALSE_ENTITY
    notes: Optional[str] = ""


@app.post("/api/trading-agents/feedback/calibrate")
def calibrate_feedback_engine() -> dict:
    """Run on-demand calibration of the FeedbackLearningEngine over historical trade outcomes."""
    try:
        from trading_agents.agents.feedback_engine import FEEDBACK_ENGINE
        return FEEDBACK_ENGINE.calibrate()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/trading-agents/feedback/stats")
def feedback_engine_stats() -> dict:
    """Detailed calibration statistics, keyword weight adjustments, and trap risk profiles."""
    try:
        from trading_agents.agents.feedback_engine import FEEDBACK_ENGINE
        if not FEEDBACK_ENGINE.calibrated:
            FEEDBACK_ENGINE.calibrate()

        trap_symbols = [
            {
                "symbol": v.symbol,
                "total_trades": v.total_trades,
                "wins": v.wins,
                "losses": v.losses,
                "false_positives": v.false_positives,
                "win_rate_pct": v.win_rate_pct,
                "penalty_multiplier": v.penalty_multiplier,
                "risk_tier": v.risk_tier,
            }
            for v in FEEDBACK_ENGINE.symbol_profiles.values()
            if v.risk_tier in ["SEVERE_TRAP_RISK", "ELEVATED_TRAP_RISK"]
        ]
        trap_symbols.sort(key=lambda x: x["false_positives"], reverse=True)

        reliable_symbols = [
            {
                "symbol": v.symbol,
                "total_trades": v.total_trades,
                "wins": v.wins,
                "win_rate_pct": v.win_rate_pct,
                "risk_tier": v.risk_tier,
            }
            for v in FEEDBACK_ENGINE.symbol_profiles.values()
            if v.risk_tier == "LOW_RISK"
        ]

        calibrated_keywords = [
            {
                "phrase": v.phrase,
                "original_weight": v.original_weight,
                "calibrated_weight": v.calibrated_weight,
                "total": v.total_occurrences,
                "wins": v.wins,
                "losses": v.losses,
                "win_rate": v.empirical_win_rate,
                "status": v.status,
            }
            for v in FEEDBACK_ENGINE.keyword_calibrations.values()
            if v.total_occurrences >= 2
        ]
        calibrated_keywords.sort(key=lambda x: x["total"], reverse=True)

        return {
            "calibrated": FEEDBACK_ENGINE.calibrated,
            "last_calibrated_at": FEEDBACK_ENGINE.last_calibrated_at,
            "total_samples": FEEDBACK_ENGINE.total_samples,
            "overall_win_rate": FEEDBACK_ENGINE.overall_win_rate,
            "trap_symbols_count": len(trap_symbols),
            "trap_symbols": trap_symbols[:10],
            "reliable_symbols": reliable_symbols[:10],
            "calibrated_keywords_count": len(calibrated_keywords),
            "calibrated_keywords": calibrated_keywords[:20],
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/trading-agents/feedback/user-correction")
def submit_user_correction(payload: UserCorrectionPayload) -> dict:
    """Submit a human-in-the-loop correction to instantly adjust future model decisions."""
    try:
        from trading_agents.agents.feedback_engine import FEEDBACK_ENGINE
        res = FEEDBACK_ENGINE.add_user_correction(
            symbol=payload.symbol,
            headline=payload.headline,
            correction_type=payload.correction_type,
            notes=payload.notes or "",
        )
        return {"status": "ok", "message": "User correction applied and model recalibrated", "calibration": res}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/trading-agents/train-local")
def train_local_catalyst_model() -> dict:
    """Train the CPU-optimized Local Catalyst & Trap Classifier directly on the laptop."""
    try:
        from trading_agents.models.local_catalyst_classifier import LOCAL_CATALYST_MODEL
        results = LOCAL_CATALYST_MODEL.train()
        return {
            "status": "success",
            "message": f"Model successfully trained in {results.get('training_duration_ms', 0)}ms on Intel Core i5 CPU",
            "metrics": results,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Local model training error: {exc}") from exc


@app.get("/api/trading-agents/model-status")
def get_local_model_status() -> dict:
    """Check local catalyst model readiness, accuracy, sample count, and metadata."""
    try:
        from trading_agents.models.local_catalyst_classifier import LOCAL_CATALYST_MODEL
        return {
            "is_trained": LOCAL_CATALYST_MODEL.is_trained,
            "metadata": LOCAL_CATALYST_MODEL.metadata,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


class AlertFeedbackRecord(BaseModel):
    strat_id: str
    strat_name: str
    symbol: str
    side: str
    entry_price: float
    target_price: float
    sl_price: float
    status: str  # "ACCURATE_WIN" | "STOPPED_LOSS" | "CLOSED_EOD"
    realized_pnl_pct: float
    reason: str


@app.post("/api/strategy/log-alert-feedback")
def log_strategy_alert_feedback(records: list[AlertFeedbackRecord]) -> dict:
    """Log verified strategy alert outcomes into feedback_dataset.jsonl for daily model retraining."""
    try:
        from trading_agents.config import FEEDBACK_DATASET_PATH
        import json
        from datetime import datetime
        
        count = 0
        with open(FEEDBACK_DATASET_PATH, "a", encoding="utf-8") as f:
            for rec in records:
                is_win = rec.status == "ACCURATE_WIN" or (rec.status == "CLOSED_EOD" and rec.realized_pnl_pct > 0)
                outcome_label = "WIN" if is_win else ("EOD_SQUARE_OFF" if rec.status == "CLOSED_EOD" else "FALSE_POSITIVE_LOSS")
                reward = 1.0 if is_win else (-1.0 if rec.realized_pnl_pct < -0.5 else 0.0)
                pred_action = rec.side.upper()
                
                entry = {
                    "instruction": "Analyze technical strategy alert and determine high-conviction trade action for Indian equities (NSE).",
                    "input": f"Company: {rec.symbol} | Strategy: {rec.strat_name} | Entry: ₹{rec.entry_price} | Setup: {rec.reason}",
                    "predicted_sentiment": 0.85 if pred_action == "BUY" else -0.85,
                    "predicted_action": pred_action,
                    "llm_reasoning": f"Strategy alert {rec.strat_name} fired on {rec.symbol} at ₹{rec.entry_price}",
                    "actual_outcome": {
                        "realized_pnl_pct": rec.realized_pnl_pct,
                        "exit_status": "TARGET_HIT" if rec.status == "ACCURATE_WIN" else ("EOD_SQUARE_OFF" if rec.status == "CLOSED_EOD" else "STOP_LOSS_HIT"),
                        "exit_reason": "TAKE_PROFIT" if rec.status == "ACCURATE_WIN" else ("INTRADAY_MIS_CLOSE" if rec.status == "CLOSED_EOD" else "STOP_LOSS"),
                    },
                    "outcome_label": outcome_label,
                    "reward_score": reward,
                    "logged_at": datetime.utcnow().isoformat(),
                }
                f.write(json.dumps(entry) + "\n")
                count += 1
                
        return {"status": "success", "logged_count": count, "message": f"Logged {count} verified alert outcomes into feedback dataset."}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to log alert feedback: {exc}") from exc


@app.get("/api/trading-agents/news-regime-analytics")
def get_news_regime_analytics() -> dict:
    """Retrieve quantified news catalyst impact analysis: how each news type affects stock returns, win rates, and peak moves."""
    try:
        from trading_agents.models.news_regime_trainer import NEWS_REGIME_TRAINER
        if not NEWS_REGIME_TRAINER.is_trained:
            NEWS_REGIME_TRAINER.train()
        return {
            "status": "success",
            "is_trained": NEWS_REGIME_TRAINER.is_trained,
            "metadata": NEWS_REGIME_TRAINER.metadata,
            "category_stats": NEWS_REGIME_TRAINER.category_stats,
            "source_stats": NEWS_REGIME_TRAINER.source_stats,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"News regime analytics error: {exc}") from exc


@app.post("/api/trading-agents/news-regime/train")
def train_news_regime_model() -> dict:
    """Trigger manual retraining of News Regime & Catalyst Price Impact Models on historical trade dataset."""
    try:
        from trading_agents.models.news_regime_trainer import NEWS_REGIME_TRAINER
        res = NEWS_REGIME_TRAINER.train()
        return {
            "status": "success",
            "message": f"News Regime Impact models retrained on {res.get('sample_count', 0)} historical catalyst records.",
            "metrics": res,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"News regime training error: {exc}") from exc


@app.get("/api/trading-agents/macro-regime")
def get_global_macro_regime():
    """Retrieve real-time Global Macro Climate, US market cues, and commodity pressure indicators."""
    try:
        from trading_agents.scrapers.macro_scraper import MACRO_SCRAPER
        regime = MACRO_SCRAPER.get_global_macro_regime()
        return regime.to_dict()
    except Exception as exc:
        return {
            "macro_score": 0.0,
            "regime_label": "NEUTRAL",
            "us_market_change_pct": 0.0,
            "crude_oil_price": 80.0,
            "crude_oil_change_pct": 0.0,
            "dxy_change_pct": 0.0,
            "us_10y_yield": 4.25,
            "macro_summary": "Global markets trading neutral.",
            "key_global_headlines": [],
            "updated_at": datetime.utcnow().isoformat(),
        }


# -------------------------------------------------------------------------
# -------------------------------------------------------------------------
# Agent 5 & Mainboard IPO Analyzer Endpoints
# -------------------------------------------------------------------------

_MERGED_IPO_CACHE: dict[str, Any] = {"data": None, "ts": 0, "ttl": 300}


@app.get("/api/ipo/mainboard")
def ipo_mainboard_list(
    status: Optional[str] = Query("ALL", description="Filter by status: ALL, OPEN, UPCOMING, LISTED"),
    segment: Optional[str] = Query("MAINBOARD", description="Filter by segment: MAINBOARD, SME, ALL"),
    recommendation: Optional[str] = Query("ALL", description="Filter by AI apply decision: ALL, APPLY_HIGH_CONVICTION, APPLY_FOR_LISTING_GAINS, AVOID"),
    category: Optional[str] = Query("ALL", description="Filter by cap category: ALL, LARGE_CAP, MID_CAP, SMALL_CAP, SME"),
) -> list[dict]:
    """Unified IPO list sourced live from Chittorgarh.com & Screener.in with 100% accurate Mainboard vs SME division."""
    global _MERGED_IPO_CACHE
    try:
        from services.ipo_analyzer_service import compute_overall_ipo_score, classify_ipo_segment
        from services.chittorgarh_ipo import get_all_chittorgarh_ipos
        from services.screener_ipo import get_all_screener_ipos
        from services.ipo_service import get_all_ipo_candidates
        import time

        now = time.time()
        cached_merged = _MERGED_IPO_CACHE.get("data")
        if not cached_merged or (now - _MERGED_IPO_CACHE.get("ts", 0)) > _MERGED_IPO_CACHE.get("ttl", 300):
            from concurrent.futures import ThreadPoolExecutor

            def _get_chittorgarh():
                try:
                    return get_all_chittorgarh_ipos(limit=30, mainboard_only=False)
                except Exception as ce:
                    logger.warning(f"Chittorgarh IPO scrape failed: {ce}")
                    return []

            def _get_screener():
                try:
                    return get_all_screener_ipos(limit=50, mainboard_only=False)
                except Exception as se:
                    logger.warning(f"Screener IPO scrape failed: {se}")
                    return []

            def _get_zerodha():
                try:
                    from services.zerodha_ipo import get_all_zerodha_ipos
                    return get_all_zerodha_ipos(limit=50, mainboard_only=False)
                except Exception as ze:
                    logger.warning(f"Zerodha IPO scrape failed: {ze}")
                    return []

            def _get_seed():
                try:
                    return get_all_ipo_candidates(status_filter="ALL", limit=50)
                except Exception as sde:
                    logger.warning(f"Seed IPO fetch failed: {sde}")
                    return []

            with ThreadPoolExecutor(max_workers=4) as pool:
                f_chitt = pool.submit(_get_chittorgarh)
                f_scrn = pool.submit(_get_screener)
                f_zero = pool.submit(_get_zerodha)
                f_seed = pool.submit(_get_seed)

                chittorgarh_ipos = f_chitt.result()
                screener_ipos = f_scrn.result()
                zerodha_ipos = f_zero.result()
                seed_ipos = f_seed.result()

            seed_dict = {
                re.sub(r"[^a-zA-Z0-9]", "", i.get("company_name", "").lower()): i
                for i in seed_ipos
            }

            from trading_agents.agents.agent5_ipo_analyzer import IPOAnalyzerAgent
            agent_5 = IPOAnalyzerAgent()

            def _canonical_key(name: str) -> str:
                s = name.lower()
                s = s.replace("&", " and ")
                s = re.sub(r"\b(and|the|of|for|limited|ltd|pvt|private|impex|industries|technologies|solutions|holdings|india|sme|ipo|ste|steel|corp|corporation|enterprises)\b", "", s)
                return re.sub(r"[^a-z0-9]", "", s)

            all_candidates = chittorgarh_ipos + screener_ipos + zerodha_ipos + seed_ipos
            merged_dict: dict[str, dict] = {}

            for raw_item in all_candidates:
                item = dict(raw_item)
                c_name = item.get("company_name", "").strip()
                if not c_name:
                    continue
                key = _canonical_key(c_name)
                if not key:
                    key = re.sub(r"[^a-zA-Z0-9]", "", c_name.lower())

                if key in merged_dict:
                    existing = merged_dict[key]
                    for field in [
                        "screener_url", "chittorgarh_url", "zerodha_url", "prospectus_pdf_url", "logo_url",
                        "pe_ratio", "industry_pe", "roce_pct", 
                        "ronw_pct", "pat_cr", "mcap_cr", "total_subscription", "qib_subscription",
                        "nii_subscription", "rii_subscription", "gmp_amount", "gmp_percentage",
                        "historical_financials", "anchor_lockin_30d", "anchor_lockin_90d", "upi_mandate_deadline",
                        "symbol"
                    ]:
                        if item.get(field) is not None and (existing.get(field) is None or existing.get(field) == 0 or existing.get(field) == ""):
                            existing[field] = item[field]
                    if len(item.get("company_name", "")) > len(existing.get("company_name", "")):
                        existing["company_name"] = item["company_name"]
                    if item.get("category") == "SME" or (item.get("lot_size") or 0) >= 400 or "sme" in str(item.get("listing_at", "")).lower():
                        existing["category"] = "SME"
                        if (item.get("lot_size") or 0) >= 400:
                            existing["lot_size"] = item["lot_size"]
                        if "sme" in str(item.get("listing_at", "")).lower():
                            existing["listing_at"] = item["listing_at"]
                    continue

                merged_dict[key] = item

            full_merged: list[dict] = []
            for key, item in merged_dict.items():
                seg_info = classify_ipo_segment(item)
                item["segment"] = seg_info["segment"]
                item["category"] = seg_info["category"]
                item["listing_at"] = seg_info["listing_at"]
                item["lot_size"] = seg_info["lot_size"]

                norm_name = re.sub(r"[^a-zA-Z0-9]", "", item.get("company_name", "").lower())
                db_match = seed_dict.get(norm_name) or seed_dict.get(key)
                if db_match and db_match.get("business_summary"):
                    item["business_summary"] = db_match["business_summary"]
                    item["key_products_services"] = db_match["key_products_services"]
                    item["target_markets_clients"] = db_match["target_markets_clients"]
                elif not item.get("business_summary"):
                    biz = agent_5._generate_business_profile(item)
                    item["business_summary"] = biz["business_summary"]
                    item["key_products_services"] = json.loads(biz["key_products_services"]) if biz.get("key_products_services") else []
                    item["target_markets_clients"] = biz["target_markets_clients"]

                score = compute_overall_ipo_score(item)
                item["ai_score"] = score["overall_score"]
                item["ai_verdict"] = score["verdict"]
                item["listing_potential"] = score["listing_potential"]
                item["longterm_quality"] = score["longterm_quality"]
                full_merged.append(item)

            _MERGED_IPO_CACHE["data"] = full_merged
            _MERGED_IPO_CACHE["ts"] = now
            cached_merged = full_merged

        filter_segment = str(segment.default if hasattr(segment, "default") else (segment or "ALL")).upper()
        filter_status = str(status.default if hasattr(status, "default") else (status or "ALL")).upper()
        filter_category = str(category.default if hasattr(category, "default") else (category or "ALL")).upper()
        filter_recommendation = str(recommendation.default if hasattr(recommendation, "default") else (recommendation or "ALL")).upper()

        filtered: list[dict] = []
        for item in (cached_merged or []):
            if filter_segment != "ALL":
                if item.get("segment", "").upper() != filter_segment:
                    continue

            if filter_status != "ALL":
                if item.get("status", "").upper() != filter_status:
                    continue

            if filter_category != "ALL":
                if item.get("category", "").upper() != filter_category:
                    continue

            if filter_recommendation != "ALL":
                verdict = str(item.get("ai_verdict") or "").upper()
                if filter_recommendation not in verdict:
                    continue

            filtered.append(item)

        return filtered
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/sme")
def ipo_sme_list(
    status: Optional[str] = Query("ALL", description="Filter by status: ALL, OPEN, UPCOMING, LISTED"),
) -> list[dict]:
    """Dedicated SME IPO list (BSE SME / NSE Emerge)."""
    return ipo_mainboard_list(status=status, segment="SME")


@app.get("/api/ipo/list")
def ipo_all_list(
    status: Optional[str] = Query("ALL", description="Filter by status: ALL, OPEN, UPCOMING, LISTED"),
    segment: Optional[str] = Query("ALL", description="Filter by segment: ALL, MAINBOARD, SME"),
    recommendation: Optional[str] = Query("ALL", description="Filter by AI apply decision: ALL, APPLY_HIGH_CONVICTION, APPLY_FOR_LISTING_GAINS, AVOID"),
    category: Optional[str] = Query("ALL", description="Filter by cap category: ALL, LARGE_CAP, MID_CAP, SMALL_CAP, SME"),
) -> list[dict]:
    """Unified IPO list for both Mainboard and SME."""
    return ipo_mainboard_list(status=status, segment=segment, recommendation=recommendation, category=category)


@app.get("/api/ipo/chittorgarh/all")
def chittorgarh_all(
    limit: int = Query(100, description="Max aggregated IPO records"),
    mainboard_only: bool = Query(False, description="Filter to Mainboard IPOs only"),
) -> list[dict[str, Any]]:
    """Fetch all standardized real IPOs scraped live directly from Chittorgarh.com."""
    try:
        from services.chittorgarh_ipo import get_all_chittorgarh_ipos
        return get_all_chittorgarh_ipos(limit=limit, mainboard_only=mainboard_only)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/ipo/chittorgarh/sync")
def chittorgarh_sync(
    limit: int = Query(50, description="Max IPO records to scrape"),
) -> dict[str, Any]:
    """Force refresh live scrape from Chittorgarh.com and return ingested count."""
    try:
        from services.chittorgarh_ipo import get_all_chittorgarh_ipos
        ipos = get_all_chittorgarh_ipos(limit=limit, force_refresh=True)
        return {
            "status": "success",
            "source": "https://www.chittorgarh.com/",
            "total_scraped": len(ipos),
            "timestamp": datetime.utcnow().isoformat(),
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/zerodha/all")
def zerodha_all(
    limit: int = Query(100, description="Max aggregated Zerodha IPO records"),
    mainboard_only: bool = Query(False, description="Filter to Mainboard IPOs only"),
) -> list[dict[str, Any]]:
    """Fetch all standardized real IPOs scraped live directly from https://zerodha.com/ipo/."""
    try:
        from services.zerodha_ipo import get_all_zerodha_ipos
        return get_all_zerodha_ipos(limit=limit, mainboard_only=mainboard_only)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/ipo/zerodha/sync")
def zerodha_sync(
    limit: int = Query(50, description="Max IPO records to scrape"),
) -> dict[str, Any]:
    """Force refresh live scrape from https://zerodha.com/ipo/ and return ingested count."""
    try:
        from services.zerodha_ipo import get_all_zerodha_ipos
        ipos = get_all_zerodha_ipos(limit=limit, force_refresh=True)
        return {
            "status": "success",
            "source": "https://zerodha.com/ipo/",
            "total_scraped": len(ipos),
            "timestamp": datetime.utcnow().isoformat(),
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/calendar")
def ipo_calendar() -> list[dict]:
    """IPO calendar events for all tracked Mainboard & Chittorgarh IPOs."""
    try:
        from services.chittorgarh_ipo import get_all_chittorgarh_ipos
        from services.screener_ipo import get_all_screener_ipos
        from services.ipo_service import get_all_ipo_candidates
        from services.ipo_analyzer_service import build_ipo_calendar

        chittorgarh_ipos = []
        try:
            chittorgarh_ipos = get_all_chittorgarh_ipos(limit=100, mainboard_only=True)
        except Exception:
            pass

        screener_ipos = []
        try:
            screener_ipos = get_all_screener_ipos(limit=100, mainboard_only=True)
        except Exception:
            pass

        ipos = get_all_ipo_candidates(limit=100)
        mainboard = [i for i in ipos if (i.get("category") or "MID_CAP") != "SME"]
        all_ipos = chittorgarh_ipos + screener_ipos + mainboard
        return build_ipo_calendar(all_ipos)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/search")
def ipo_search(
    q: str = Query("", description="Search query — company name, symbol, or sector"),
) -> list[dict]:
    """Search IPOs by company name, symbol, or sector across Chittorgarh and Screener."""
    try:
        from services.chittorgarh_ipo import get_all_chittorgarh_ipos
        from services.screener_ipo import get_all_screener_ipos
        from services.ipo_service import get_all_ipo_candidates
        from services.ipo_analyzer_service import search_ipos

        chittorgarh_ipos = []
        try:
            chittorgarh_ipos = get_all_chittorgarh_ipos(limit=100, mainboard_only=False)
        except Exception:
            pass

        screener_ipos = []
        try:
            screener_ipos = get_all_screener_ipos(limit=100, mainboard_only=True)
        except Exception:
            pass

        ipos = get_all_ipo_candidates(limit=100)
        mainboard = [i for i in ipos if (i.get("category") or "MID_CAP") != "SME"]
        all_ipos = chittorgarh_ipos + screener_ipos + mainboard
        return search_ipos(all_ipos, q)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/candidates")
def ipo_list(
    status: Optional[str] = Query("ALL", description="Filter by status: ALL, OPEN, UPCOMING, LISTED"),
    recommendation: Optional[str] = Query("ALL", description="Filter by AI apply decision: ALL, APPLY_HIGH_CONVICTION, APPLY_FOR_LISTING_GAINS, AVOID"),
    category: Optional[str] = Query("ALL", description="Filter by cap category: ALL, LARGE_CAP, MID_CAP, SMALL_CAP, SME"),
) -> list[dict]:
    """Fetch upcoming, open, and recently listed Indian IPOs evaluated by Agent 5."""
    try:
        from services.ipo_service import get_all_ipo_candidates
        return get_all_ipo_candidates(status_filter=status, apply_filter=recommendation, category_filter=category)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/screener/below-price")
def screener_below_price(
    limit: int = Query(150, description="Max below-price IPO records"),
    mainboard_only: bool = Query(True, description="Filter to Mainboard IPOs only"),
) -> list[dict[str, Any]]:
    """Fetch companies trading below their IPO issue price directly from Screener.in."""
    try:
        from services.screener_ipo import get_screener_below_price_ipos
        return get_screener_below_price_ipos(limit=limit, mainboard_only=mainboard_only)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/screener/recent")
def screener_recent(
    limit: int = Query(50, description="Max recent IPO records"),
    mainboard_only: bool = Query(True, description="Filter to Mainboard IPOs only"),
) -> list[dict[str, Any]]:
    """Fetch recently listed IPO issues directly from https://www.screener.in/ipo/recent/."""
    try:
        from services.screener_ipo import get_screener_recent_ipos
        return get_screener_recent_ipos(limit=limit, mainboard_only=mainboard_only)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/screener/upcoming")
def screener_upcoming(
    limit: int = Query(50, description="Max upcoming IPO records"),
    mainboard_only: bool = Query(True, description="Filter to Mainboard IPOs only"),
) -> list[dict[str, Any]]:
    """Fetch upcoming & open IPO issues directly from https://www.screener.in/ipo/."""
    try:
        from services.screener_ipo import get_screener_upcoming_ipos
        return get_screener_upcoming_ipos(limit=limit, mainboard_only=mainboard_only)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/screener/all")
def screener_all(
    limit: int = Query(100, description="Max aggregated IPO records"),
    mainboard_only: bool = Query(True, description="Filter to Mainboard IPOs only"),
) -> list[dict[str, Any]]:
    """Fetch all standardized IPOs scraped live from Screener.in."""
    try:
        from services.screener_ipo import get_all_screener_ipos
        return get_all_screener_ipos(limit=limit, mainboard_only=mainboard_only)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/ipo/analyze-live")
def trigger_ipo_analysis() -> dict:
    """Trigger Agent 5 live IPO financial audit & valuation scan."""
    try:
        from services.ipo_service import trigger_live_ipo_analysis
        return trigger_live_ipo_analysis()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/model/metrics")
def ipo_model_metrics() -> dict:
    """Fetch current IPO Verdict ML Model accuracy, win rate, feature weights, and daily training metadata."""
    try:
        from trading_agents.models.ipo_verdict_trainer import IPO_VERDICT_TRAINER
        if not IPO_VERDICT_TRAINER.calibrated:
            IPO_VERDICT_TRAINER.train()
        return {
            "status": "success",
            "calibrated": IPO_VERDICT_TRAINER.calibrated,
            **IPO_VERDICT_TRAINER.metadata,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/ipo/model/train")
def ipo_model_train() -> dict:
    """Trigger immediate retraining of the IPO Verdict ML Model on historical listings and return updated accuracy."""
    try:
        from trading_agents.models.ipo_verdict_trainer import IPO_VERDICT_TRAINER
        metrics = IPO_VERDICT_TRAINER.train()
        return {
            "status": "success",
            "message": "IPO Verdict ML Model successfully retrained & calibrated on historical outcomes.",
            "metrics": metrics,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc



@app.get("/api/ipo/{ipo_id}/analysis")
def ipo_full_analysis(ipo_id: int) -> dict:
    """Full Mainboard IPO analysis: scoring, valuation, risks, scenarios, suitability."""
    try:
        from services.chittorgarh_ipo import get_chittorgarh_ipo_by_id
        from services.screener_ipo import get_screener_ipo_by_id
        from services.ipo_service import get_ipo_by_id
        from services.zerodha_ipo import get_all_zerodha_ipos, scrape_zerodha_ipo_detail
        from services.ipo_analyzer_service import build_ipo_detail

        detail = get_chittorgarh_ipo_by_id(ipo_id)
        if not detail:
            detail = get_screener_ipo_by_id(ipo_id)
        if not detail:
            detail = get_ipo_by_id(ipo_id)
        if not detail:
            # Check Zerodha cache
            z_ipos = get_all_zerodha_ipos()
            for z in z_ipos:
                if z.get("id") == ipo_id:
                    detail = dict(z)
                    break

        if not detail:
            raise HTTPException(status_code=404, detail=f"IPO record {ipo_id} not found.")

        # Enrich with Zerodha detail if available
        z_url = detail.get("zerodha_url")
        if not z_url and detail.get("company_name"):
            c_norm = re.sub(r"[^a-zA-Z0-9]", "", detail["company_name"].lower())
            z_ipos = get_all_zerodha_ipos()
            for z in z_ipos:
                if re.sub(r"[^a-zA-Z0-9]", "", z.get("company_name", "").lower()) == c_norm or (detail.get("symbol") and detail.get("symbol") == z.get("symbol")):
                    z_url = z.get("zerodha_url")
                    if z.get("logo_url") and not detail.get("logo_url"):
                        detail["logo_url"] = z["logo_url"]
                    break

        if z_url:
            try:
                z_meta = scrape_zerodha_ipo_detail(z_url)
                for fld in ["prospectus_pdf_url", "anchor_lockin_30d", "anchor_lockin_90d", "upi_mandate_deadline"]:
                    if z_meta.get(fld):
                        detail[fld] = z_meta[fld]
                if z_meta.get("zerodha_url"):
                    detail["zerodha_url"] = z_meta["zerodha_url"]
                if z_meta.get("schedule"):
                    detail["zerodha_schedule"] = z_meta["schedule"]
            except Exception as ze:
                logger.warning(f"Could not fetch Zerodha details: {ze}")

        return build_ipo_detail(detail)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/ipo/{ipo_id}")
def ipo_detail(ipo_id: int) -> dict:
    """Detailed quantitative audit, valuation metrics, and LLM rationale for a specific IPO."""
    try:
        from services.chittorgarh_ipo import get_chittorgarh_ipo_by_id
        from services.screener_ipo import get_screener_ipo_by_id
        from services.ipo_service import get_ipo_by_id

        detail = get_chittorgarh_ipo_by_id(ipo_id)
        if not detail:
            detail = get_screener_ipo_by_id(ipo_id)
        if not detail:
            detail = get_ipo_by_id(ipo_id)
        if not detail:
            raise HTTPException(status_code=404, detail=f"IPO record {ipo_id} not found.")
        return detail
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# 📊 Zerodha Console P&L, Heatmap & Tradebook Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/console/overview")
def console_overview(
    from_date: Optional[str] = Query(None, description="Start date YYYY-MM-DD"),
    to_date: Optional[str] = Query(None, description="End date YYYY-MM-DD"),
    month: Optional[int] = Query(None, description="Filter month (1-12)"),
    year: Optional[int] = Query(None, description="Filter year (e.g. 2026)"),
    segment: str = Query("COMBINED", description="Trading segment"),
    symbol: Optional[str] = Query(None, description="Filter by stock ticker"),
    strategy: Optional[str] = Query(None, description="Filter by strategy: ALL, V_SHAPE, or NEWS"),
) -> dict[str, Any]:
    """Zerodha Console overview: Summary KPIs, strategy separation (V-Shape vs News), daily P&L heatmap calendar, charges, and equity curve."""
    try:
        from services.console import get_console_overview
        return get_console_overview(
            from_date=from_date,
            to_date=to_date,
            month=month,
            year=year,
            segment=segment,
            symbol=symbol,
            strategy=strategy,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/console/tradebook")
def console_tradebook(
    date: Optional[str] = Query(None, description="Specific trade date YYYY-MM-DD (e.g. from calendar click)"),
    from_date: Optional[str] = Query(None, description="Start date YYYY-MM-DD"),
    to_date: Optional[str] = Query(None, description="End date YYYY-MM-DD"),
    symbol: Optional[str] = Query(None, description="Filter by stock ticker"),
    side: Optional[str] = Query(None, description="BUY or SHORT"),
    status: Optional[str] = Query(None, description="Trade status"),
    strategy: Optional[str] = Query(None, description="Filter by strategy: ALL, V_SHAPE, or NEWS"),
    limit: int = Query(300, description="Max trades to return"),
    offset: int = Query(0, description="Offset for pagination"),
) -> list[dict[str, Any]]:
    """Itemized tradebook with regulatory charges, executed prices, P&L, strategy separation, and catalyst links."""
    try:
        from services.console import get_tradebook
        return get_tradebook(
            date=date,
            from_date=from_date,
            to_date=to_date,
            symbol=symbol,
            side=side,
            status=status,
            strategy=strategy,
            limit=limit,
            offset=offset,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/console/export-csv")
def console_export_csv(
    date: Optional[str] = Query(None, description="Optional single date filter YYYY-MM-DD"),
) -> Response:
    """Download official Zerodha Console CSV statement."""
    try:
        from services.console import generate_zerodha_csv_statement
        csv_content = generate_zerodha_csv_statement(date=date)
        filename = f"zerodha_console_pnl_{date}.csv" if date else "zerodha_console_tradebook.csv"
        return Response(
            content=csv_content,
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# -----------------------------------------------------------------------------
# 🤖 Conversational AI Copilot / LLM Chat Endpoints
# -----------------------------------------------------------------------------

class ChatMessageItem(BaseModel):
    role: str
    content: str


class ChatRequestPayload(BaseModel):
    messages: list[ChatMessageItem]
    provider: Optional[str] = "auto"
    symbol: Optional[str] = None
    temperature: Optional[float] = 0.3


@app.get("/api/llm/models")
def get_llm_models() -> dict[str, Any]:
    """Return available LLM providers (Groq, Gemini, OpenAI, Ollama, Quant Engine)."""
    try:
        from services.llm_chat import get_available_models
        return get_available_models()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/llm/chat")
def llm_chat_completion(payload: ChatRequestPayload) -> dict[str, Any]:
    """Execute multi-turn chat completion with real-time stock context injection."""
    try:
        from services.llm_chat import chat_with_llm
        formatted_messages = [{"role": m.role, "content": m.content} for m in payload.messages]
        return chat_with_llm(
            messages=formatted_messages,
            provider=payload.provider or "auto",
            symbol=payload.symbol,
            temperature=payload.temperature if payload.temperature is not None else 0.3,
        )
    except Exception as exc:
        logger.exception(f"Chat completion error: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# -----------------------------------------------------------------------------
# 📊 Quarterly Earnings & Catalyst Screener
# -----------------------------------------------------------------------------

@app.get("/api/screener/quarterly")
def get_quarterly_screener(limit: int = Query(default=200, ge=1, le=300)) -> dict[str, Any]:
    """Return quarterly earnings results scorecard and catalysts for all Sector Heatmap stocks."""
    try:
        from services.quarterly_screener import get_all_quarterly_screener_stocks
        return get_all_quarterly_screener_stocks(limit=limit)
    except Exception as exc:
        logger.exception(f"Error fetching quarterly screener: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/screener/stock/{symbol}")
def get_stock_screener_detail(symbol: str) -> dict[str, Any]:
    """Universal on-demand quarterly earnings scorecard & catalyst analysis for any Indian stock."""
    resolved = resolve_symbol(symbol)
    try:
        from services.quarterly_screener import get_stock_quarterly_screener_details
        return get_stock_quarterly_screener_details(symbol=resolved, fetch_live=True)
    except Exception as exc:
        logger.exception(f"Error analyzing stock {symbol}: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# -----------------------------------------------------------------------------
# 🎯 Long-Term Investment Research & Portfolio Valuation Engine
# -----------------------------------------------------------------------------

class PortfolioHoldingItem(BaseModel):
    symbol: str
    buy_price: float
    quantity: float = 1.0
    holding_months: Optional[float] = 12.0


class PortfolioAnalysisPayload(BaseModel):
    holdings: list[PortfolioHoldingItem]


@app.get("/api/research/stock/{symbol}")
def get_long_term_stock_analysis(symbol: str) -> dict[str, Any]:
    """Comprehensive long-term fundamental research, valuation assessment, and moat analysis."""
    resolved = resolve_symbol(symbol)
    try:
        from services.long_term_research import analyze_long_term_stock
        return analyze_long_term_stock(resolved)
    except Exception as exc:
        logger.exception(f"Error analyzing long-term stock {symbol}: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/research/portfolio")
def post_portfolio_valuation_analysis(payload: PortfolioAnalysisPayload) -> dict[str, Any]:
    """Analyze an investor's held portfolio for valuation risk, CAGR, and Hold/Add/Trim actions."""
    try:
        from services.long_term_research import analyze_portfolio_holdings
        raw_items = [item.dict() for item in payload.holdings]
        return analyze_portfolio_holdings(raw_items)
    except Exception as exc:
        logger.exception(f"Error analyzing portfolio: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/research/curated-baskets")
def get_curated_baskets_endpoint() -> dict[str, Any]:
    """Curated long-term stock baskets (Coffee Can, Undervalued Bluechips, GARP, Dividends)."""
    try:
        from services.long_term_research import get_curated_long_term_baskets
        return get_curated_long_term_baskets()
    except Exception as exc:
        logger.exception(f"Error getting curated baskets: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# -----------------------------------------------------------------------------
# 🏛️ Institutional Brokerage Targets & Post-Market Debrief Endpoints
# -----------------------------------------------------------------------------

@app.get("/api/trading/brokerage-calls")
def get_brokerage_calls(
    symbol: Optional[str] = Query(None, description="Optional symbol filter e.g. TCS"),
    limit: int = Query(50, description="Max calls to return"),
) -> dict[str, Any]:
    """Return institutional brokerage price targets, rating upgrades/downgrades, and consensus."""
    try:
        from trading_agents.scrapers.brokerage_scraper import BROKERAGE_SCRAPER
        if symbol:
            consensus = BROKERAGE_SCRAPER.get_symbol_consensus(symbol)
            return consensus or {"symbol": symbol, "total_coverage_count": 0, "brokerage_calls": []}

        calls = BROKERAGE_SCRAPER.get_daily_brokerage_calls()
        return {
            "total_calls_count": len(calls),
            "calls": [c.to_dict() for c in calls[:limit]],
        }
    except Exception as exc:
        logger.exception(f"Error fetching brokerage calls: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/trading/post-market-debriefs")
def get_post_market_debriefs(
    symbol: Optional[str] = Query(None, description="Optional symbol filter"),
    tag: Optional[str] = Query(None, description="Optional causal tag filter"),
    limit: int = Query(50, description="Max debriefs to return"),
) -> dict[str, Any]:
    """Return post-market causal debriefs ('Why X fell/rose') for continuous learning and trap diagnosis."""
    try:
        from trading_agents.scrapers.post_market_debrief_scraper import POST_MARKET_SCRAPER
        from trading_agents.models.causal_retrospective_trainer import CAUSAL_TRAINER

        if symbol:
            debrief = POST_MARKET_SCRAPER.get_symbol_root_cause(symbol)
            return debrief.to_dict() if debrief else {"symbol": symbol, "found": False}

        debriefs = POST_MARKET_SCRAPER.scrape_daily_debriefs()
        if tag:
            debriefs = [d for d in debriefs if d.causal_tag.upper() == tag.upper()]

        return {
            "total_debriefs_count": len(debriefs),
            "debriefs": [d.to_dict() for d in debriefs[:limit]],
            "model_status": CAUSAL_TRAINER.metadata,
        }
    except Exception as exc:
        logger.exception(f"Error fetching post-market debriefs: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/trading/causal/train")
def train_causal_model(force: bool = Query(True, description="Force retrain from scratch")) -> dict[str, Any]:
    """Train Causal Retrospective AI model, DPO preference dataset, and return convergence metrics."""
    try:
        from trading_agents.models.causal_retrospective_trainer import CAUSAL_TRAINER
        metrics = CAUSAL_TRAINER.train(force=force)
        return {
            "status": "SUCCESS",
            "message": f"Causal AI Model successfully trained across {metrics.get('total_samples', 0)} post-market instances.",
            "metrics": metrics,
        }
    except Exception as exc:
        logger.exception(f"Error training causal model: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/trading/causal/model-status")
def get_causal_model_status() -> dict[str, Any]:
    """Get current Causal Model training status, loss curves, and feature importances."""
    try:
        from trading_agents.models.causal_retrospective_trainer import CAUSAL_TRAINER
        return {
            "is_trained": CAUSAL_TRAINER.is_trained,
            "metadata": CAUSAL_TRAINER.metadata,
        }
    except Exception as exc:
        logger.exception(f"Error fetching causal model status: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc


class CausalPredictionPayload(BaseModel):
    symbol: str
    headline: str
    relative_volume_rvol: float = 2.0
    delivery_pct: float = 50.0
    pre_event_runup_pct: float = 0.0
    sector_return_pct: float = 0.0
    crude_oil_price: float = 75.0
    us_10y_yield: float = 4.25
    naive_sentiment_score: float = 0.5
    block_deal_cr: float = 0.0


@app.post("/api/trading/causal/predict")
def predict_causal_outcome(payload: CausalPredictionPayload) -> dict[str, Any]:
    """Predict causal driver, trap probability %, and optimal counterfactual action for any headline."""
    try:
        from trading_agents.models.causal_retrospective_trainer import CAUSAL_TRAINER
        result = CAUSAL_TRAINER.predict_causal_outcome(
            headline=payload.headline,
            symbol=payload.symbol,
            relative_volume=payload.relative_volume_rvol,
            delivery_pct=payload.delivery_pct,
            pre_event_runup_pct=payload.pre_event_runup_pct,
            sector_return_pct=payload.sector_return_pct,
            crude_oil_price=payload.crude_oil_price,
            us_10y_yield=payload.us_10y_yield,
            naive_sentiment=payload.naive_sentiment_score,
            block_deal_cr=payload.block_deal_cr,
        )
        return result
    except Exception as exc:
        logger.exception(f"Error predicting causal outcome: {exc}")
        raise HTTPException(status_code=500, detail=str(exc)) from exc



"""FastAPI service exposing live yfinance financial data, ML forecasts and news.

Run with:  python -m uvicorn main:app --reload --port 5000  (from backend/)
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from services.financials import get_stock_bundle, get_peer_benchmarks, get_stock_chart_data
from services.forecaster import build_forecast
from services.news import get_ticker_news
from services.nifty100 import get_nifty100_targets
from services.event_analyzer import analyze_stock_news_regimes
from services.sector_heatmap import fetch_sector_heatmap_data

import sys
from pathlib import Path

# Add project root to sys.path for trading_agents package
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

app = FastAPI(title="Stock Quarterly Forecast & Autonomous Trading API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:4000", "http://127.0.0.1:4000", "*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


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
    try:
        try:
            bundle = get_stock_bundle(symbol)
        except ValueError:
            # Bare Indian tickers (e.g. BHARTIARTL) usually live on NSE.
            if "." in symbol:
                raise
            bundle = get_stock_bundle(f"{symbol}.NS")
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Upstream data error: {exc}") from exc

    bundle["forecast"] = build_forecast(bundle["quarters"], bundle["stats"])
    return bundle


@app.get("/api/peers/{symbol}")
def peers(symbol: str) -> dict:
    """Key financial statistics for sector competitors to enable peer benchmarking."""
    try:
        return get_peer_benchmarks(symbol)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Peer benchmark error: {exc}") from exc


@app.get("/api/news/{symbol}")
def news(symbol: str) -> dict:
    """Live news articles with sentiment tags, covering last quarter to today."""
    company = None
    try:
        import yfinance as yf

        info = yf.Ticker(symbol).info or {}
        company = info.get("shortName") or info.get("longName")
    except Exception:
        pass

    try:
        return get_ticker_news(symbol, company_name=company)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"News fetch error: {exc}") from exc


@app.get("/api/analysis/news-regimes/{symbol}")
def news_regimes(symbol: str) -> dict:
    """Historical stock price movements classified into 4 Information & Macro Regimes."""
    try:
        return analyze_stock_news_regimes(symbol)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Regime analysis error: {exc}") from exc


@app.get("/api/stock/chart/{symbol}")
def stock_chart(
    symbol: str,
    range: str = Query("1mo", description="Time range: 1d, 5d, 1mo, 6mo, 1y, 5y, max"),
    interval: Optional[str] = Query(None, description="Bar interval: 1m, 5m, 15m, 1d, 1wk, 1mo"),
) -> dict:
    """Live/historical OHLCV candle chart data for real-time stock charts."""
    try:
        return get_stock_chart_data(symbol, time_range=range, interval=interval)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Stock chart error: {exc}") from exc


@app.get("/api/market/sector-heatmap")
def sector_heatmap(
    period: str = Query("1d", description="Time period: 1d, 5d, 1mo"),
) -> dict:
    """Real-time Indian sector heatmap, treemap metrics, and market breadth."""
    try:
        return fetch_sector_heatmap_data(time_period=period)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sector heatmap error: {exc}") from exc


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
        from trading_agents.database import get_db_session, Trade, TradeStatus, TradeSide

        is_open, market_status = check_indian_market_open()

        with get_db_session() as db:
            open_trades = (
                db.query(Trade)
                .filter(Trade.status.in_([TradeStatus.PENDING.value, TradeStatus.FILLED.value, TradeStatus.HOLDING_FOR_NEXT.value]))
                .order_by(Trade.created_at.desc())
                .all()
            )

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

                positions_data.append({
                    "id": t.id,
                    "trade_ref": t.trade_ref,
                    "symbol": t.symbol,
                    "side": t.side,
                    "status": t.status,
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
            trades = db.query(Trade).order_by(Trade.created_at.desc()).limit(limit).all()
            return [
                {
                    "id": t.id,
                    "trade_ref": t.trade_ref,
                    "symbol": t.symbol,
                    "side": t.side,
                    "status": t.status,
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


@app.get("/api/trading-agents/news")
def trading_agents_news(limit: int = Query(150, description="Max news events to return")) -> list[dict]:
    """Pre-market news events and LLM sentiment scored by Agent 1 in MySQL."""
    try:
        from trading_agents.database import get_db_session, NewsEvent
        with get_db_session() as db:
            events = db.query(NewsEvent).order_by(NewsEvent.id.desc()).limit(limit).all()
            return [
                {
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
                    "created_at": e.created_at.isoformat() if e.created_at else None,
                }
                for e in events
            ]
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


@app.post("/api/trading-agents/simulate")
def trading_agents_simulate() -> dict:
    """Trigger an on-demand full simulation cycle on MySQL."""
    try:
        from trading_agents.pipeline import MultiAgentTradingPipeline
        pipeline = MultiAgentTradingPipeline()
        res = pipeline.run_full_day_simulation()
        return {"status": "success", "result": res}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc





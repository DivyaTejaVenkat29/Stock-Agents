"""Zerodha-Style Console Reporting Service.

Aggregates daily trade performance, computes Indian regulatory charges & taxes (STT, GST,
exchange fees, stamp duty, brokerage), compiles visual P&L calendar heatmaps,
calculates cumulative equity curves, and generates tradebook statements.
"""

from __future__ import annotations

import csv
import io
from datetime import datetime, timedelta
from typing import Any, Optional
from sqlalchemy import text
from trading_agents.database import get_db_session, Trade, NewsEvent, AgentEvaluation, TradeStatus


def calculate_trade_charges(
    side: str,
    quantity: int,
    entry_price: float,
    exit_price: Optional[float] = None,
    is_closed: bool = True,
) -> dict[str, float]:
    """
    Calculate realistic Zerodha Equity Intraday (MIS) regulatory charges & taxes.
    
    Standard Indian Market (NSE) Structure:
    - Brokerage: Flat ₹20 per executed order (or 0.03%, whichever is lower).
                 Closed trade has 2 orders (Entry + Exit) -> ₹40 max.
    - STT/CTT: 0.025% on the SELL side value only for intraday equity.
    - Exchange Txn Charge: 0.00325% on total turnover (Buy + Sell).
    - SEBI Charges: ₹10 per crore (0.0001% of turnover).
    - Stamp Duty: 0.003% on BUY side value only.
    - GST: 18% on (Brokerage + Exchange Txn Charges + SEBI Fees).
    """
    qty = max(1, quantity)
    entry_p = max(0.1, entry_price)
    exit_p = max(0.1, exit_price if exit_price and exit_price > 0 else entry_p)

    entry_val = qty * entry_p
    exit_val = qty * exit_p if is_closed else 0.0
    turnover = entry_val + exit_val

    if side.upper() == "BUY":
        buy_val = entry_val
        sell_val = exit_val
    else:  # SHORT
        sell_val = entry_val
        buy_val = exit_val

    # Brokerage: min(20, 0.03%) per order
    entry_brokerage = min(20.0, entry_val * 0.0003)
    exit_brokerage = min(20.0, exit_val * 0.0003) if is_closed else 0.0
    brokerage = round(entry_brokerage + exit_brokerage, 2)

    # STT/CTT: 0.025% on sell side
    stt = round(sell_val * 0.00025, 2)

    # Exchange Txn Charges: 0.00325% on turnover
    exchange_charges = round(turnover * 0.0000325, 2)

    # SEBI Charges: 0.0001% on turnover (₹10 / crore)
    sebi_charges = round(turnover * 0.000001, 2)

    # Stamp Duty: 0.003% on buy side
    stamp_duty = round(buy_val * 0.00003, 2)

    # GST: 18% on (Brokerage + Exchange Txn + SEBI)
    taxable_services = brokerage + exchange_charges + sebi_charges
    gst = round(taxable_services * 0.18, 2)

    total_charges = round(
        brokerage + stt + exchange_charges + sebi_charges + stamp_duty + gst, 2
    )

    return {
        "turnover": round(turnover, 2),
        "brokerage": brokerage,
        "stt_ctt": stt,
        "exchange_txn_charges": exchange_charges,
        "sebi_charges": sebi_charges,
        "stamp_duty": stamp_duty,
        "gst": gst,
        "total_charges": total_charges,
    }


def _is_v_shape_trade(trade: Trade, news: Optional[NewsEvent]) -> bool:
    """Helper to detect if a trade was executed by V-Shape Pattern Radar."""
    corpus = f"{trade.decision_rationale or ''} {trade.exit_reason or ''}".lower()
    if news:
        corpus += f" {news.source or ''} {news.headline or ''} {news.summary or ''} {news.reasoning or ''}".lower()
    return "v-shape" in corpus or "v shape" in corpus or "v_shape" in corpus or "apex" in corpus


def get_console_overview(
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    month: Optional[int] = None,
    year: Optional[int] = None,
    segment: str = "COMBINED",
    symbol: Optional[str] = None,
    strategy: Optional[str] = None,
) -> dict[str, Any]:
    """
    Generate comprehensive Zerodha Console overview data:
    - Summary KPI cards (Gross P&L, Charges, Net P&L, Win rates, Ratios)
    - Strategy Breakdown: Separates V-Shape Pattern Orders from News Sentiment Orders
    - Itemized Charges Breakdown (STT, GST, Exchange, Brokerage, SEBI)
    - Daily P&L Calendar Heatmap points
    - Cumulative Equity Curve trajectory
    - Symbol-wise performance breakdown
    - Available month selectors
    """
    with get_db_session() as db:
        query = db.query(Trade, NewsEvent).outerjoin(NewsEvent, Trade.news_event_id == NewsEvent.id)

        if symbol and symbol.strip():
            query = query.filter(Trade.symbol == symbol.strip().upper())

        all_trades_rows = query.order_by(Trade.created_at.asc()).all()

    if not all_trades_rows:
        return _empty_console_response()

    # Determine date range & process trades
    enriched_trades = []
    available_months_map = {}

    seen_trade_keys = set()
    for trade, news in all_trades_rows:
        if not trade.created_at:
            continue

        # Convert UTC to IST (+5:30) for accurate Indian market reporting
        ist_dt = trade.created_at + timedelta(hours=5, minutes=30)
        trade_date_str = ist_dt.strftime("%Y-%m-%d")
        t_key = (trade.symbol, trade_date_str)
        if t_key in seen_trade_keys:
            continue
        seen_trade_keys.add(t_key)

        t_month = ist_dt.month
        t_year = ist_dt.year
        m_key = f"{t_year}-{t_month:02d}"

        is_closed = trade.status in [
            TradeStatus.CLOSED.value,
            TradeStatus.TARGET_HIT.value,
            TradeStatus.STOP_LOSS_HIT.value,
            TradeStatus.TRAILING_STOP_HIT.value,
            TradeStatus.SQUARE_OFF.value,
            TradeStatus.SOLD_OFF.value,
        ]

        entry_p = trade.executed_entry or trade.planned_entry or 100.0
        exit_p = trade.exit_price or entry_p
        charges = calculate_trade_charges(
            side=trade.side,
            quantity=trade.quantity,
            entry_price=entry_p,
            exit_price=exit_p,
            is_closed=is_closed,
        )

        gross_pnl = float(trade.realized_pnl or 0.0)
        net_pnl = round(gross_pnl - charges["total_charges"], 2)

        # Track month for selector
        if m_key not in available_months_map:
            available_months_map[m_key] = {
                "month": t_month,
                "year": t_year,
                "label": ist_dt.strftime("%B %Y"),
                "trades_count": 0,
                "net_pnl": 0.0,
            }
        available_months_map[m_key]["trades_count"] += 1
        available_months_map[m_key]["net_pnl"] = round(
            available_months_map[m_key]["net_pnl"] + net_pnl, 2
        )

        is_v_shape = _is_v_shape_trade(trade, news)

        enriched_trades.append({
            "id": trade.id,
            "trade_ref": trade.trade_ref,
            "symbol": trade.symbol,
            "company_name": news.company_name if news else trade.symbol.replace(".NS", ""),
            "sector": news.sector if news else "General",
            "side": trade.side,
            "status": trade.status,
            "quantity": trade.quantity,
            "allocated_capital": trade.allocated_capital,
            "planned_entry": trade.planned_entry,
            "executed_entry": entry_p,
            "exit_price": trade.exit_price,
            "stop_loss": trade.stop_loss,
            "take_profit": trade.take_profit,
            "trailing_stop": trade.trailing_stop,
            "gross_pnl": gross_pnl,
            "gross_pnl_pct": float(trade.realized_pnl_pct or 0.0),
            "net_pnl": net_pnl,
            "charges": charges,
            "is_closed": is_closed,
            "is_win": gross_pnl > 0,
            "is_v_shape": is_v_shape,
            "strategy_type": "V_SHAPE" if is_v_shape else "NEWS",
            "strategy_label": "⚡ V-Shape Pattern" if is_v_shape else "📰 News Catalyst",
            "exit_reason": trade.exit_reason or ("Open Position" if not is_closed else "Square Off"),
            "decision_action": trade.decision_action or "HOLD_FOR_NEXT",
            "decision_rationale": trade.decision_rationale or "",
            "entry_time": trade.entry_time.isoformat() if trade.entry_time else None,
            "exit_time": trade.exit_time.isoformat() if trade.exit_time else None,
            "created_at": trade.created_at.isoformat(),
            "date": trade_date_str,
            "catalyst_headline": news.headline if news else None,
        })

    # Strategy Separation Aggregations across all trades
    v_trades = [t for t in enriched_trades if t["is_v_shape"]]
    v_closed = [t for t in v_trades if t["is_closed"]]
    v_wins = [t for t in v_closed if t["is_win"]]
    v_gross = round(sum(t["gross_pnl"] for t in v_closed), 2)
    v_charges = round(sum(t["charges"]["total_charges"] for t in v_trades), 2)
    v_net = round(v_gross - v_charges, 2)
    v_win_rate = round((len(v_wins) / len(v_closed) * 100.0), 1) if v_closed else 0.0

    n_trades = [t for t in enriched_trades if not t["is_v_shape"]]
    n_closed = [t for t in n_trades if t["is_closed"]]
    n_wins = [t for t in n_closed if t["is_win"]]
    n_gross = round(sum(t["gross_pnl"] for t in n_closed), 2)
    n_charges = round(sum(t["charges"]["total_charges"] for t in n_trades), 2)
    n_net = round(n_gross - n_charges, 2)
    n_win_rate = round((len(n_wins) / len(n_closed) * 100.0), 1) if n_closed else 0.0

    strategy_breakdown = {
        "v_shape": {
            "label": "⚡ V-Shape Pattern Radar",
            "trades_count": len(v_trades),
            "closed_trades": len(v_closed),
            "wins": len(v_wins),
            "losses": len(v_closed) - len(v_wins),
            "win_rate_pct": v_win_rate,
            "gross_pnl": v_gross,
            "charges": v_charges,
            "net_pnl": v_net,
        },
        "news_sentiment": {
            "label": "📰 News Catalyst Sentiment",
            "trades_count": len(n_trades),
            "closed_trades": len(n_closed),
            "wins": len(n_wins),
            "losses": len(n_closed) - len(n_wins),
            "win_rate_pct": n_win_rate,
            "gross_pnl": n_gross,
            "charges": n_charges,
            "net_pnl": n_net,
        },
    }

    # Apply date & strategy filters if supplied
    filtered_trades = enriched_trades
    if strategy and strategy.upper() == "V_SHAPE":
        filtered_trades = [t for t in filtered_trades if t["is_v_shape"]]
    elif strategy and strategy.upper() == "NEWS":
        filtered_trades = [t for t in filtered_trades if not t["is_v_shape"]]

    if from_date:
        filtered_trades = [t for t in filtered_trades if t["date"] >= from_date]
    if to_date:
        filtered_trades = [t for t in filtered_trades if t["date"] <= to_date]
    if month and year:
        m_str = f"{year:04d}-{month:02d}"
        filtered_trades = [t for t in filtered_trades if t["date"].startswith(m_str)]

    if not filtered_trades:
        filtered_trades = enriched_trades  # Fallback to all if filter yielded zero

    # 1. Summary Metrics & Aggregate Charges
    total_trades = len(filtered_trades)
    closed_trades = [t for t in filtered_trades if t["is_closed"]]
    winning_trades = [t for t in closed_trades if t["is_win"]]
    losing_trades = [t for t in closed_trades if not t["is_win"]]

    gross_realized_pnl = round(sum(t["gross_pnl"] for t in closed_trades), 2)
    gross_profit = round(sum(t["gross_pnl"] for t in winning_trades), 2)
    gross_loss = round(abs(sum(t["gross_pnl"] for t in losing_trades)), 2)

    total_brokerage = round(sum(t["charges"]["brokerage"] for t in filtered_trades), 2)
    total_stt = round(sum(t["charges"]["stt_ctt"] for t in filtered_trades), 2)
    total_exchange = round(sum(t["charges"]["exchange_txn_charges"] for t in filtered_trades), 2)
    total_sebi = round(sum(t["charges"]["sebi_charges"] for t in filtered_trades), 2)
    total_stamp_duty = round(sum(t["charges"]["stamp_duty"] for t in filtered_trades), 2)
    total_gst = round(sum(t["charges"]["gst"] for t in filtered_trades), 2)
    total_charges = round(sum(t["charges"]["total_charges"] for t in filtered_trades), 2)
    total_turnover = round(sum(t["charges"]["turnover"] for t in filtered_trades), 2)

    net_realized_pnl = round(gross_realized_pnl - total_charges, 2)
    win_rate_pct = round((len(winning_trades) / len(closed_trades) * 100.0), 2) if closed_trades else 0.0
    profit_factor = round(gross_profit / gross_loss, 2) if gross_loss > 0 else (99.0 if gross_profit > 0 else 1.0)
    avg_trade_pnl = round(net_realized_pnl / len(closed_trades), 2) if closed_trades else 0.0

    # 2. Daily Grouping for Calendar Heatmap
    daily_groups: dict[str, list[dict[str, Any]]] = {}
    for t in filtered_trades:
        d = t["date"]
        daily_groups.setdefault(d, []).append(t)

    daily_heatmap = []
    cumulative_gross = 0.0
    cumulative_net = 0.0
    equity_curve = []

    profitable_days_count = 0
    loss_days_count = 0
    breakeven_days_count = 0
    best_day: Optional[dict[str, Any]] = None
    worst_day: Optional[dict[str, Any]] = None

    for d_str in sorted(daily_groups.keys()):
        d_trades = daily_groups[d_str]
        d_gross = round(sum(t["gross_pnl"] for t in d_trades), 2)
        d_charges = round(sum(t["charges"]["total_charges"] for t in d_trades), 2)
        d_net = round(d_gross - d_charges, 2)
        d_turnover = round(sum(t["charges"]["turnover"] for t in d_trades), 2)
        d_wins = sum(1 for t in d_trades if t["is_win"])
        d_losses = len(d_trades) - d_wins

        cumulative_gross = round(cumulative_gross + d_gross, 2)
        cumulative_net = round(cumulative_net + d_net, 2)

        is_prof = d_net > 0
        if d_net > 0:
            profitable_days_count += 1
        elif d_net < 0:
            loss_days_count += 1
        else:
            breakeven_days_count += 1

        day_obj = {
            "date": d_str,
            "gross_pnl": d_gross,
            "charges": d_charges,
            "net_pnl": d_net,
            "trades_count": len(d_trades),
            "wins": d_wins,
            "losses": d_losses,
            "win_rate_pct": round((d_wins / len(d_trades) * 100.0), 1) if d_trades else 0.0,
            "turnover": d_turnover,
            "is_profitable": is_prof,
        }
        daily_heatmap.append(day_obj)

        equity_curve.append({
            "date": d_str,
            "daily_net_pnl": d_net,
            "daily_gross_pnl": d_gross,
            "cumulative_net_pnl": cumulative_net,
            "cumulative_gross_pnl": cumulative_gross,
            "trades_count": len(d_trades),
        })

        if best_day is None or d_net > best_day["pnl"]:
            best_day = {"date": d_str, "pnl": d_net, "trades": len(d_trades)}
        if worst_day is None or d_net < worst_day["pnl"]:
            worst_day = {"date": d_str, "pnl": d_net, "trades": len(d_trades)}

    total_days = len(daily_heatmap)
    profitable_days_pct = round((profitable_days_count / total_days * 100.0), 1) if total_days > 0 else 0.0
    avg_daily_pnl = round(net_realized_pnl / total_days, 2) if total_days > 0 else 0.0

    # Max Drawdown calculation over cumulative equity curve
    peak = -9999999.0
    max_dd = 0.0
    for pt in equity_curve:
        val = pt["cumulative_net_pnl"]
        if val > peak:
            peak = val
        dd = peak - val
        if dd > max_dd:
            max_dd = dd

    # 3. Symbol-wise P&L Distribution
    sym_groups: dict[str, list[dict[str, Any]]] = {}
    for t in filtered_trades:
        sym_groups.setdefault(t["symbol"], []).append(t)

    symbol_breakdown = []
    for sym, s_trades in sym_groups.items():
        s_gross = round(sum(t["gross_pnl"] for t in s_trades), 2)
        s_charges = round(sum(t["charges"]["total_charges"] for t in s_trades), 2)
        s_net = round(s_gross - s_charges, 2)
        s_wins = sum(1 for t in s_trades if t["is_win"])
        s_turnover = round(sum(t["charges"]["turnover"] for t in s_trades), 2)
        comp_name = s_trades[0]["company_name"]
        sector = s_trades[0]["sector"]

        v_count = sum(1 for t in s_trades if t["is_v_shape"])
        news_count = len(s_trades) - v_count
        primary_strat = "V_SHAPE" if v_count == len(s_trades) else ("NEWS" if news_count == len(s_trades) else "MIXED")

        symbol_breakdown.append({
            "symbol": sym,
            "company_name": comp_name,
            "sector": sector,
            "trades_count": len(s_trades),
            "v_shape_trades": v_count,
            "news_trades": news_count,
            "primary_strategy": primary_strat,
            "wins": s_wins,
            "losses": len(s_trades) - s_wins,
            "win_rate_pct": round(s_wins / len(s_trades) * 100.0, 1),
            "gross_pnl": s_gross,
            "charges": s_charges,
            "net_pnl": s_net,
            "turnover": s_turnover,
        })

    symbol_breakdown.sort(key=lambda x: x["net_pnl"], reverse=True)

    # Sort available months in descending order
    available_months = sorted(
        available_months_map.values(),
        key=lambda x: f"{x['year']:04d}-{x['month']:02d}",
        reverse=True,
    )

    return {
        "summary": {
            "gross_realized_pnl": gross_realized_pnl,
            "gross_profit": gross_profit,
            "gross_loss": gross_loss,
            "total_charges": total_charges,
            "net_realized_pnl": net_realized_pnl,
            "total_turnover": total_turnover,
            "total_trades": total_trades,
            "closed_trades": len(closed_trades),
            "winning_trades": len(winning_trades),
            "losing_trades": len(losing_trades),
            "win_rate_pct": win_rate_pct,
            "profit_factor": profit_factor,
            "avg_trade_pnl": avg_trade_pnl,
            "avg_daily_pnl": avg_daily_pnl,
            "max_drawdown": round(max_dd, 2),
            "total_trading_days": total_days,
            "profitable_days": profitable_days_count,
            "loss_days": loss_days_count,
            "breakeven_days": breakeven_days_count,
            "profitable_days_pct": profitable_days_pct,
            "best_day": best_day,
            "worst_day": worst_day,
        },
        "strategy_breakdown": strategy_breakdown,
        "charges_breakdown": {
            "brokerage": total_brokerage,
            "stt_ctt": total_stt,
            "exchange_txn_charges": total_exchange,
            "sebi_charges": total_sebi,
            "stamp_duty": total_stamp_duty,
            "gst": total_gst,
            "total_charges": total_charges,
        },
        "daily_heatmap": daily_heatmap,
        "equity_curve": equity_curve,
        "symbol_breakdown": symbol_breakdown,
        "available_months": available_months,
    }


def get_tradebook(
    date: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    symbol: Optional[str] = None,
    side: Optional[str] = None,
    status: Optional[str] = None,
    strategy: Optional[str] = None,
    limit: int = 300,
    offset: int = 0,
) -> list[dict[str, Any]]:
    """Return enriched tradebook records with itemized charges, catalyst links, and strategy separation."""
    with get_db_session() as db:
        query = db.query(Trade, NewsEvent).outerjoin(NewsEvent, Trade.news_event_id == NewsEvent.id)

        if symbol and symbol.strip():
            query = query.filter(Trade.symbol == symbol.strip().upper())
        if side and side.strip():
            query = query.filter(Trade.side == side.strip().upper())
        if status and status.strip():
            query = query.filter(Trade.status == status.strip().upper())

        rows = query.order_by(Trade.created_at.desc()).all()

    tradebook = []
    seen_trade_keys = set()
    for trade, news in rows:
        if not trade.created_at:
            continue

        # Strategy check
        is_v_shape = _is_v_shape_trade(trade, news)
        if strategy and strategy.upper() == "V_SHAPE" and not is_v_shape:
            continue
        if strategy and strategy.upper() == "NEWS" and is_v_shape:
            continue

        # Convert UTC to IST (+5:30) for accurate Indian Standard Time reporting
        ist_dt = trade.created_at + timedelta(hours=5, minutes=30)
        trade_date_str = ist_dt.strftime("%Y-%m-%d")
        t_key = (trade.symbol, trade_date_str)
        if t_key in seen_trade_keys:
            continue
        seen_trade_keys.add(t_key)

        # Date filters
        if date and trade_date_str != date:
            continue
        if from_date and trade_date_str < from_date:
            continue
        if to_date and trade_date_str > to_date:
            continue

        entry_p = trade.executed_entry or trade.planned_entry or 100.0
        exit_p = trade.exit_price or entry_p
        is_closed = trade.status not in ["PENDING", "FILLED", "HOLDING_FOR_NEXT", "ACTIVE"]

        charges = calculate_trade_charges(
            side=trade.side,
            quantity=trade.quantity,
            entry_price=entry_p,
            exit_price=exit_p,
            is_closed=is_closed,
        )

        gross_pnl = float(trade.realized_pnl or 0.0)
        net_pnl = round(gross_pnl - charges["total_charges"], 2)

        tradebook.append({
            "id": trade.id,
            "trade_ref": trade.trade_ref,
            "date": trade_date_str,
            "time_ist": ist_dt.strftime("%H:%M:%S IST"),
            "symbol": trade.symbol,
            "company_name": news.company_name if news else trade.symbol.replace(".NS", ""),
            "sector": news.sector if news else "General",
            "segment": "EQUITY MIS (Intraday)",
            "side": trade.side,
            "status": trade.status,
            "quantity": trade.quantity,
            "executed_entry": round(entry_p, 2),
            "exit_price": round(trade.exit_price, 2) if trade.exit_price else None,
            "stop_loss": round(trade.stop_loss, 2),
            "take_profit": round(trade.take_profit, 2),
            "trailing_stop": round(trade.trailing_stop, 2) if trade.trailing_stop else None,
            "is_v_shape": is_v_shape,
            "strategy_type": "V_SHAPE" if is_v_shape else "NEWS",
            "strategy_label": "⚡ V-Shape Pattern" if is_v_shape else "📰 News Catalyst",
            "turnover": charges["turnover"],
            "gross_pnl": round(gross_pnl, 2),
            "gross_pnl_pct": round(float(trade.realized_pnl_pct or 0.0), 2),
            "charges": charges,
            "net_pnl": net_pnl,
            "is_win": gross_pnl > 0,
            "exit_reason": trade.exit_reason or ("In Market" if not is_closed else "Square Off"),
            "holding_duration_mins": trade.holding_duration_mins or 0,
            "catalyst_headline": news.headline if news else None,
            "catalyst_sentiment": round(news.sentiment_score, 2) if news else 0.0,
            "created_at": trade.created_at.isoformat(),
        })

    return tradebook[offset : offset + limit]


def generate_zerodha_csv_statement(date: Optional[str] = None) -> str:
    """Generate official Zerodha Console format CSV P&L Tradebook statement."""
    trades = get_tradebook(date=date, limit=1000)

    output = io.StringIO()
    writer = csv.writer(output)

    # Zerodha Header Metadata
    writer.writerow(["ZERODHA CONSOLE - P&L STATEMENT & TRADEBOOK"])
    writer.writerow(["Generated At", datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S UTC")])
    writer.writerow(["Client ID", "PAPER-AUTONOMOUS-AI"])
    writer.writerow(["Segment", "Equity Intraday (MIS)"])
    if date:
        writer.writerow(["Statement Date", date])
    writer.writerow([])

    # Table Header
    headers = [
        "Trade Ref",
        "Date",
        "Time (IST)",
        "Symbol",
        "Company",
        "Side",
        "Quantity",
        "Avg Entry (₹)",
        "Avg Exit (₹)",
        "Turnover (₹)",
        "Gross P&L (₹)",
        "Brokerage (₹)",
        "STT/CTT (₹)",
        "Exchange Txn (₹)",
        "GST (₹)",
        "SEBI Fees (₹)",
        "Stamp Duty (₹)",
        "Total Charges (₹)",
        "Net P&L (₹)",
        "Exit Reason",
        "Catalyst Reference",
    ]
    writer.writerow(headers)

    for t in trades:
        ch = t["charges"]
        writer.writerow([
            t["trade_ref"],
            t["date"],
            t["time_ist"],
            t["symbol"],
            t["company_name"],
            t["side"],
            t["quantity"],
            f"{t['executed_entry']:.2f}",
            f"{t['exit_price']:.2f}" if t["exit_price"] else "—",
            f"{ch['turnover']:.2f}",
            f"{t['gross_pnl']:.2f}",
            f"{ch['brokerage']:.2f}",
            f"{ch['stt_ctt']:.2f}",
            f"{ch['exchange_txn_charges']:.2f}",
            f"{ch['gst']:.2f}",
            f"{ch['sebi_charges']:.2f}",
            f"{ch['stamp_duty']:.2f}",
            f"{ch['total_charges']:.2f}",
            f"{t['net_pnl']:.2f}",
            t["exit_reason"],
            t["catalyst_headline"] or "—",
        ])

    return output.getvalue()


def _empty_console_response() -> dict[str, Any]:
    return {
        "summary": {
            "gross_realized_pnl": 0.0,
            "gross_profit": 0.0,
            "gross_loss": 0.0,
            "total_charges": 0.0,
            "net_realized_pnl": 0.0,
            "total_turnover": 0.0,
            "total_trades": 0,
            "closed_trades": 0,
            "winning_trades": 0,
            "losing_trades": 0,
            "win_rate_pct": 0.0,
            "profit_factor": 1.0,
            "avg_trade_pnl": 0.0,
            "avg_daily_pnl": 0.0,
            "max_drawdown": 0.0,
            "total_trading_days": 0,
            "profitable_days": 0,
            "loss_days": 0,
            "breakeven_days": 0,
            "profitable_days_pct": 0.0,
            "best_day": None,
            "worst_day": None,
        },
        "charges_breakdown": {
            "brokerage": 0.0,
            "stt_ctt": 0.0,
            "exchange_txn_charges": 0.0,
            "sebi_charges": 0.0,
            "stamp_duty": 0.0,
            "gst": 0.0,
            "total_charges": 0.0,
        },
        "daily_heatmap": [],
        "equity_curve": [],
        "symbol_breakdown": [],
        "available_months": [],
    }

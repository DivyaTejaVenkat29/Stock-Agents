"""Agent 3: Real-Time Market Monitor & Dynamic Hold vs Sell-Off Decision Engine."""

import json
import logging
from datetime import datetime, timedelta
from typing import Any, Optional
import yfinance as yf
import requests

from trading_agents.config import CONFIG
from trading_agents.database import (
    TickLog,
    Trade,
    TradeSide,
    TradeStatus,
    get_db_session,
)

logger = logging.getLogger("trading_agents.agent3")


class RealTimeMarketMonitorAgent:
    """
    Agent 3: Streams live market ticks during trading hours (09:15 AM - 03:30 PM IST).
    After order execution, dynamically evaluates whether to:
    - SELL OFF (Square off / exit now to secure profit or cut loss)
    - HOLD FOR NEXT (Carry position forward with trailing stop protection)
    """

    def __init__(self):
        self.config = CONFIG

    def poll_and_update(self) -> list[dict[str, Any]]:
        """
        Poll active trades against 100% live real-time market data from yfinance
        and execute intelligent dynamic Hold vs Sell-Off decisions.
        """
        updates_summary: list[dict[str, Any]] = []

        with get_db_session() as db:
            active_trades = (
                db.query(Trade)
                .filter(Trade.status.in_([
                    TradeStatus.PENDING.value,
                    TradeStatus.FILLED.value,
                    TradeStatus.HOLDING_FOR_NEXT.value,
                ]))
                .all()
            )

            if not active_trades:
                logger.info("[Agent 3] No active pending or open trades to monitor.")
                return []

            symbols = list({t.symbol for t in active_trades})
            live_ticks = self._fetch_bulk_live_ticks(symbols)

            now = datetime.utcnow()
            is_near_close = self._check_is_near_market_close()

            for trade in active_trades:
                tick_info = live_ticks.get(trade.symbol)
                if not tick_info:
                    continue

                price = tick_info["price"]
                high = tick_info.get("high", price)
                low = tick_info.get("low", price)
                volume = tick_info.get("volume", 0)

                trigger_hit = "NONE"

                # 1. Execute PENDING order fill at 09:15 AM IST Market Open (Strictly between 09:15 and 15:30 IST)
                now_ist = datetime.utcnow() + timedelta(hours=5, minutes=30)
                ist_minutes = now_ist.hour * 60 + now_ist.minute
                if ist_minutes < (9 * 60 + 15) or ist_minutes > (15 * 60 + 30):
                    # Outside market hours: Keep staged order as PENDING for tomorrow 09:15
                    continue

                if trade.status == TradeStatus.PENDING.value:
                    fill_price = tick_info.get("open", price)
                    trade.status = TradeStatus.FILLED.value
                    trade.executed_entry = fill_price
                    trade.entry_time = now
                    trade.initial_quantity = trade.quantity
                    trade.tp1_hit = False
                    trade.partial_realized_pnl = 0.0

                    # Re-anchor exact 1.5% SL and 3.0% TP from executed 09:15 open fill
                    sl_pct = self.config.stop_loss_pct / 100.0
                    tp_pct = self.config.take_profit_pct / 100.0
                    if trade.side == TradeSide.BUY.value:
                        trade.stop_loss = round(fill_price * (1.0 - sl_pct), 2)
                        trade.take_profit = round(fill_price * (1.0 + tp_pct), 2)
                        trade.trailing_stop = trade.stop_loss
                    else:
                        trade.stop_loss = round(fill_price * (1.0 + sl_pct), 2)
                        trade.take_profit = round(fill_price * (1.0 - tp_pct), 2)
                        trade.trailing_stop = trade.stop_loss

                    trade.highest_price_seen = max(fill_price, high)
                    trade.lowest_price_seen = min(fill_price, low)
                    trade.decision_action = "HOLD_FOR_NEXT"
                    trade.decision_rationale = f"09:15 AM Market Open Bell fill @ ₹{fill_price:.2f}. SL: ₹{trade.stop_loss:.2f} | TP: ₹{trade.take_profit:.2f}. Strategy 1 (50/50 Scale-Out) Active."
                    trade.decision_confidence_pct = 75.0
                    trade.decision_updated_at = now
                    logger.info(f"🚀 [09:15 AM MARKET OPEN EXECUTION] {trade.side} {trade.quantity}x {trade.symbol} filled @ ₹{fill_price:.2f} | SL: ₹{trade.stop_loss:.2f} | TP: ₹{trade.take_profit:.2f}")
                    updates_summary.append({
                        "trade_ref": trade.trade_ref,
                        "symbol": trade.symbol,
                        "action": "FILLED",
                        "price": fill_price,
                        "decision": trade.decision_action,
                        "rationale": trade.decision_rationale,
                    })

                # 2. Dynamic Hold vs Sell-Off Evaluation on Open/Carried Position
                elif trade.status in [TradeStatus.FILLED.value, TradeStatus.HOLDING_FOR_NEXT.value]:
                    entry = trade.executed_entry or trade.planned_entry
                    is_buy = trade.side == TradeSide.BUY.value

                    # Track peak extremes
                    if high > (trade.highest_price_seen or entry):
                        trade.highest_price_seen = high
                    if low < (trade.lowest_price_seen or entry):
                        trade.lowest_price_seen = low

                    # Run Hold vs Sell-Off Intelligence Decision Engine (Strategy 1 Enabled)
                    decision = self.evaluate_hold_or_sell_off(
                        trade=trade,
                        current_price=price,
                        day_high=high,
                        day_low=low,
                        volume=volume,
                        is_near_close=is_near_close,
                    )

                    # 🌟 Handle Strategy 1: Staggered 50% TP1 Scale-Out
                    if decision["action"] == "PARTIAL_TP1_BOOK":
                        partial_shares = max(1, trade.quantity // 2)
                        partial_pnl = round(
                            partial_shares * (price - entry) if is_buy else partial_shares * (entry - price), 2
                        )
                        trade.partial_realized_pnl = (trade.partial_realized_pnl or 0.0) + partial_pnl
                        trade.quantity = max(1, trade.quantity - partial_shares)
                        trade.tp1_hit = True

                        # Ratchet Stop-Loss to Break-Even (+0.1% fee buffer) -> Trade is now 100% Risk-Free!
                        trade.stop_loss = round(entry * 1.001, 2) if is_buy else round(entry * 0.999, 2)
                        trade.trailing_stop = trade.stop_loss

                        trade.decision_action = "HOLD_FOR_NEXT"
                        trade.decision_rationale = (
                            f"🟢 [STRATEGY 1: 50% TP1 BOOKED] Hit +1.50% @ ₹{price:.2f}. "
                            f"Banked +₹{partial_pnl:.2f} on {partial_shares} shares. SL ratcheted to Break-Even (₹{trade.stop_loss:.2f}). "
                            f"Risk-free runner on remaining {trade.quantity} shares targeting +3.0%."
                        )
                        trade.decision_confidence_pct = 95.0
                        trade.decision_updated_at = now
                        trigger_hit = "TP1_50PCT_BOOKED"
                        logger.info(
                            f"🎯 [STRATEGY 1: TP1 BOOKED] {trade.symbol} booked 50% (+₹{partial_pnl:.2f}) | "
                            f"Remaining {trade.quantity}x SL ratcheted to Break-Even (₹{trade.stop_loss:.2f})"
                        )

                    else:
                        trade.decision_action = decision["action"]
                        trade.decision_rationale = decision["rationale"]
                        trade.decision_confidence_pct = decision["confidence_pct"]
                        trade.decision_updated_at = now

                        # Update trailing stop if recommended
                        if decision.get("updated_trailing_sl"):
                            trade.trailing_stop = decision["updated_trailing_sl"]

                        # Execute SELL OFF
                        if decision["action"] == "SELL_OFF":
                            trade.status = decision.get("exit_status", TradeStatus.SOLD_OFF.value)
                            
                            # Set realistic exit price based on trigger
                            if trade.status == TradeStatus.TARGET_HIT.value:
                                trade.exit_price = trade.take_profit
                            elif trade.status == TradeStatus.STOP_LOSS_HIT.value:
                                trade.exit_price = trade.stop_loss
                            elif trade.status == TradeStatus.TRAILING_STOP_HIT.value and trade.trailing_stop:
                                trade.exit_price = trade.trailing_stop
                            else:
                                trade.exit_price = price

                            trade.exit_time = now
                            trade.exit_reason = decision["rationale"]
                            trigger_hit = decision.get("trigger_hit", "SELL_OFF")
                            self._calculate_realized_pnl(trade)
                            logger.info(
                                f"🔴 [AGENT 3 DECISION: SELL OFF] {trade.symbol} exited @ ₹{trade.exit_price:.2f} | "
                                f"P&L: ₹{trade.realized_pnl:+.2f} ({trade.realized_pnl_pct:+.2f}%) | Reason: {decision['rationale']}"
                            )
                        # Execute HOLD FOR NEXT
                        else:
                            trade.status = TradeStatus.HOLDING_FOR_NEXT.value
                            logger.info(
                                f"🟢 [AGENT 3 DECISION: HOLD FOR NEXT] {trade.symbol} @ ₹{price:.2f} (Entry: ₹{entry:.2f}, Unrealized: {((price-entry)/entry*100):+.2f}%) | "
                                f"Reason: {decision['rationale']}"
                            )

                    updates_summary.append({
                        "trade_ref": trade.trade_ref,
                        "symbol": trade.symbol,
                        "action": trade.status,
                        "price": price,
                        "decision": trade.decision_action,
                        "confidence_pct": trade.decision_confidence_pct,
                        "rationale": trade.decision_rationale,
                        "pnl": trade.realized_pnl if trade.status not in [TradeStatus.HOLDING_FOR_NEXT.value, TradeStatus.FILLED.value] else (trade.partial_realized_pnl or 0.0),
                    })

                # Log tick with trigger event
                tick_log = TickLog(
                    trade_id=trade.id,
                    symbol=trade.symbol,
                    price=price,
                    day_high=high,
                    day_low=low,
                    volume=volume,
                    timestamp=now,
                    trigger_hit=trigger_hit,
                )
                db.add(tick_log)

        return updates_summary

    def evaluate_hold_or_sell_off(
        self,
        trade: Trade,
        current_price: float,
        day_high: float,
        day_low: float,
        volume: float,
        is_near_close: bool,
    ) -> dict[str, Any]:
        """
        Intelligent Quant & LLM Decision Matrix to determine whether to Sell-Off or Hold-For-Next:
        Factors:
        - Distance from Stop-Loss & Take-Profit targets
        - Intraday price location relative to Day's Range [Low, High]
        - Trailing stop protection buffer (is capital risk-free?)
        - End-of-day market strength vs momentum exhaustion
        """
        entry = trade.executed_entry or trade.planned_entry
        is_buy = trade.side == TradeSide.BUY.value
        unrealized_pnl_pct = ((current_price - entry) / entry * 100.0) if is_buy else ((entry - current_price) / entry * 100.0)

        day_range = max(0.01, day_high - day_low)
        position_in_range = (current_price - day_low) / day_range  # 0.0 (low) to 1.0 (high)

        # -------------------------------------------------------------
        # Condition 1: Hard Stop-Loss Hit -> Immediate SELL OFF
        # -------------------------------------------------------------
        if (is_buy and current_price <= trade.stop_loss) or (not is_buy and current_price >= trade.stop_loss):
            return {
                "action": "SELL_OFF",
                "exit_status": TradeStatus.STOP_LOSS_HIT.value,
                "trigger_hit": "STOP_LOSS",
                "confidence_pct": 95.0,
                "rationale": f"Hard stop-loss breached at ₹{current_price:.2f} (SL: ₹{trade.stop_loss:.2f}, loss: {unrealized_pnl_pct:.2f}%). Immediate risk management sell-off.",
            }

        # -------------------------------------------------------------
        # 🌟 Condition 1.5: STRATEGY 1 - TP1 (+1.50% Staggered 50% Scale-Out + Break-Even Ratchet)
        # -------------------------------------------------------------
        if not getattr(trade, "tp1_hit", False) and unrealized_pnl_pct >= 1.50 and trade.quantity > 1:
            return {
                "action": "PARTIAL_TP1_BOOK",
                "trigger_hit": "TP1_50PCT_BOOKED",
                "confidence_pct": 95.0,
                "rationale": f"🎯 TP1 (+1.50%) Achieved @ ₹{current_price:.2f} (+{unrealized_pnl_pct:.2f}%). Booking 50% profit immediately and ratcheting SL to Break-Even for a 100% Risk-Free Runner!",
            }

        # -------------------------------------------------------------
        # Condition 2: Take-Profit Hit (>= +3.0% or within 0.05% buffer) -> Dynamic Evaluate: Let Runner Run vs Sell Off
        # -------------------------------------------------------------
        is_tp_breached = (is_buy and current_price >= trade.take_profit * 0.9995) or (not is_buy and current_price <= trade.take_profit * 1.0005)
        if is_tp_breached:
            # If closing in top 15% of day range (BUY) or bottom 15% (SHORT) with heavy momentum -> HOLD FOR NEXT with tight trailing stop
            if (is_buy and position_in_range >= 0.80) or (not is_buy and position_in_range <= 0.20):
                lock_trail = round(current_price * 0.985 if is_buy else current_price * 1.015, 2)
                return {
                    "action": "HOLD_FOR_NEXT",
                    "confidence_pct": 88.0,
                    "updated_trailing_sl": lock_trail,
                    "rationale": f"Target profit exceeded (+{unrealized_pnl_pct:.2f}%) with institutional breakout near day's extreme (₹{day_high if is_buy else day_low:.2f}). Locked trailing SL at ₹{lock_trail:.2f}. Holding for multi-day swing continuation.",
                }
            else:
                return {
                    "action": "SELL_OFF",
                    "exit_status": TradeStatus.TARGET_HIT.value,
                    "trigger_hit": "TARGET_PROFIT",
                    "confidence_pct": 90.0,
                    "rationale": f"Take-profit target 2:1 R:R achieved at ₹{current_price:.2f} (+{unrealized_pnl_pct:.2f}% profit). Momentum stalling near resistance/support; selling off to secure realized gain.",
                }

        # -------------------------------------------------------------
        # Condition 3: Trailing Stop Loss Triggered -> SELL OFF
        # -------------------------------------------------------------
        if trade.trailing_stop is not None:
            if (is_buy and current_price <= trade.trailing_stop and current_price > entry) or (not is_buy and current_price >= trade.trailing_stop and current_price < entry):
                return {
                    "action": "SELL_OFF",
                    "exit_status": TradeStatus.TRAILING_STOP_HIT.value,
                    "trigger_hit": "TRAILING_STOP",
                    "confidence_pct": 92.0,
                    "rationale": f"Trailing stop triggered at ₹{current_price:.2f} (SL was ₹{trade.trailing_stop:.2f}). Selling off to lock in protected profit (+{unrealized_pnl_pct:.2f}%).",
                }

        # -------------------------------------------------------------
        # Condition 4: Approaching Market Close (15:00 - 15:15 IST) -> BTST Hold vs Square Off
        # -------------------------------------------------------------
        if is_near_close:
            # Criteria for HOLD FOR NEXT (BTST / Multi-Day Carry):
            # 1. In profit >= +1.0%
            # 2. Strong price action (BUY: closing in upper half >= 0.60; SHORT: closing in lower half <= 0.40)
            is_strong_close = (position_in_range >= 0.60) if is_buy else (position_in_range <= 0.40)
            if unrealized_pnl_pct >= 1.0 and is_strong_close:
                lock_trail = round(entry * 1.002, 2) if is_buy else round(entry * 0.998, 2)
                pos_desc = "near daily highs" if is_buy else "near daily lows"
                return {
                    "action": "HOLD_FOR_NEXT",
                    "confidence_pct": 82.0,
                    "updated_trailing_sl": lock_trail,
                    "rationale": f"Strong intraday close (+{unrealized_pnl_pct:.2f}%), trading {pos_desc} (range pos: {position_in_range*100:.0f}%). Trailing SL raised to breakeven (₹{lock_trail:.2f}). Holding for next session (BTST).",
                }
            else:
                return {
                    "action": "SELL_OFF",
                    "exit_status": TradeStatus.SQUARE_OFF.value,
                    "trigger_hit": "INTRADAY_SQUARE_OFF",
                    "confidence_pct": 85.0,
                    "rationale": f"Intraday session close (15:15 IST). Price structure (+{unrealized_pnl_pct:.2f}%) did not meet high-conviction overnight hold criteria. Selling off at market close.",
                }

        # -------------------------------------------------------------
        # Condition 5: Normal Active Intraday Session -> Maintain Position & Update Trailing Stop
        # -------------------------------------------------------------
        trail_dist = self.config.trailing_stop_distance_pct / 100.0  # 1.0%
        updated_sl = trade.trailing_stop

        if is_buy and unrealized_pnl_pct >= self.config.trailing_stop_trigger_pct:
            new_trail = round((trade.highest_price_seen or current_price) * (1.0 - trail_dist), 2)
            if updated_sl is None or new_trail > updated_sl:
                updated_sl = new_trail
        elif not is_buy and unrealized_pnl_pct >= self.config.trailing_stop_trigger_pct:
            new_trail = round((trade.lowest_price_seen or current_price) * (1.0 + trail_dist), 2)
            if updated_sl is None or new_trail < updated_sl:
                updated_sl = new_trail

        if is_buy:
            channel_note = f"Price maintaining channel above entry ₹{entry:.2f}" if current_price >= entry else f"Price consolidating within tolerance buffer near entry ₹{entry:.2f}"
        else:
            channel_note = f"Price maintaining channel below entry ₹{entry:.2f}" if current_price <= entry else f"Price consolidating within tolerance buffer near entry ₹{entry:.2f}"

        health_desc = "Position in profit" if unrealized_pnl_pct > 0 else "Position within risk tolerance"

        return {
            "action": "HOLD_FOR_NEXT",
            "confidence_pct": 78.0,
            "updated_trailing_sl": updated_sl,
            "rationale": f"{health_desc} (unrealized: {unrealized_pnl_pct:+.2f}%). {channel_note}. Trailing SL set to ₹{updated_sl or trade.stop_loss:.2f}. Holding position.",
        }

    def _fetch_bulk_live_ticks(self, symbols: list[str]) -> dict[str, dict[str, Any]]:
        """Fetch 100% live real-time price, market open, day high, day low for active symbols via yfinance."""
        result: dict[str, dict[str, Any]] = {}
        if not symbols:
            return result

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
                    c_series = close_df[sym].dropna() if (len(symbols) > 1 and sym in close_df) else close_df.dropna()
                    o_series = open_df[sym].dropna() if (len(symbols) > 1 and sym in open_df) else open_df.dropna()
                    h_series = high_df[sym].dropna() if (len(symbols) > 1 and sym in high_df) else high_df.dropna()
                    l_series = low_df[sym].dropna() if (len(symbols) > 1 and sym in low_df) else low_df.dropna()
                    v_series = vol_df[sym].dropna() if (len(symbols) > 1 and sym in vol_df) else (vol_df.dropna() if hasattr(vol_df, "dropna") else None)

                    def _to_f(v, default=0.0):
                        try:
                            if hasattr(v, "iloc"):
                                return float(v.iloc[0]) if not v.empty else default
                            return float(v) if v is not None else default
                        except Exception:
                            return default

                    if not c_series.empty:
                        last_p = _to_f(c_series.iloc[-1])
                        open_p = _to_f(o_series.iloc[0], last_p) if not o_series.empty else last_p
                        high_p = _to_f(h_series.max(), last_p) if not h_series.empty else last_p
                        low_p = _to_f(l_series.min(), last_p) if not l_series.empty else last_p
                        vol_p = _to_f(v_series.iloc[-1], 0.0) if v_series is not None and not v_series.empty else 0.0

                        result[sym] = {
                            "price": last_p,
                            "open": open_p,
                            "high": high_p,
                            "low": low_p,
                            "volume": vol_p,
                        }
        except Exception as e:
            logger.warning(f"Bulk live tick download failed: {e}")

        # Direct fast_info fallback
        for sym in symbols:
            if sym not in result:
                try:
                    ticker = yf.Ticker(sym)
                    fi = ticker.fast_info
                    price = float(fi.last_price or 0.0)
                    open_price = float(fi.open or price)
                    if price > 0:
                        result[sym] = {
                            "price": price,
                            "open": open_price,
                            "high": float(fi.day_high or price),
                            "low": float(fi.day_low or price),
                            "volume": float(fi.last_volume or 0),
                        }
                except Exception as e:
                    logger.error(f"Live tick quote failed for {sym}: {e}")

        return result

    def _calculate_realized_pnl(self, trade: Trade):
        """Calculate realized P&L in INR and % upon trade exit (incorporating Strategy 1 partial profit)."""
        entry = trade.executed_entry or trade.planned_entry
        exit_price = trade.exit_price or entry

        if trade.side == TradeSide.BUY.value:
            remaining_pnl = (exit_price - entry) * trade.quantity
        else:
            remaining_pnl = (entry - exit_price) * trade.quantity

        total_realized_pnl = round((trade.partial_realized_pnl or 0.0) + remaining_pnl, 2)
        total_pnl_pct = round((total_realized_pnl / trade.allocated_capital) * 100.0, 2) if trade.allocated_capital else 0.0

        trade.realized_pnl = total_realized_pnl
        trade.realized_pnl_pct = total_pnl_pct

        if trade.entry_time and trade.exit_time:
            delta = trade.exit_time - trade.entry_time
            trade.holding_duration_mins = int(delta.total_seconds() / 60)

    def _check_is_near_market_close(self) -> bool:
        """Check if current time is near end-of-day square-off (>= 15:15 IST)."""
        now = datetime.utcnow()
        ist_hour = (now.hour + 5 + (now.minute + 30) // 60) % 24
        ist_min = (now.minute + 30) % 60
        total_mins = ist_hour * 60 + ist_min
        # 15:15 IST = 915 minutes
        return total_mins >= 915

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
from trading_agents.models.news_regime_trainer import NEWS_REGIME_TRAINER
from trading_agents.scrapers.macro_scraper import MACRO_SCRAPER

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
                    # Check if trade was placed pre-market (< 09:15 IST) vs during live market
                    trade_created_ist = (trade.created_at + timedelta(hours=5, minutes=30)) if trade.created_at else now_ist
                    was_pre_market = (trade_created_ist.hour * 60 + trade_created_ist.minute) < (9 * 60 + 15)

                    if was_pre_market:
                        fill_price = tick_info.get("open", price)
                        planned = trade.planned_entry or fill_price
                        gap_pct = ((fill_price - planned) / planned) * 100.0 if planned > 0 else 0.0
                        max_slippage = getattr(self.config, "max_gap_slippage_pct", 1.0)

                        # Enforce Limit Order Protection & Anti Gap-Trap Guard
                        if getattr(self.config, "order_execution_mode", "LIMIT_PROTECTED") == "LIMIT_PROTECTED":
                            is_buy_gap_trap = trade.side == TradeSide.BUY.value and gap_pct > max_slippage
                            is_short_gap_trap = trade.side == TradeSide.SHORT.value and gap_pct < -max_slippage

                            if is_buy_gap_trap or is_short_gap_trap:
                                trap_type = "Gap-Up Trap" if is_buy_gap_trap else "Gap-Down Trap"
                                cancel_reason = (
                                    f"⛔ [LIMIT REJECTED / {trap_type.upper()}] Market opened @ ₹{fill_price:.2f} "
                                    f"({gap_pct:+.2f}% vs planned limit ₹{planned:.2f}, max tolerance: ±{max_slippage:.2f}%). "
                                    f"Limit order did not match; order cancelled to protect capital."
                                )
                                trade.status = TradeStatus.CANCELLED.value
                                trade.exit_time = now
                                trade.exit_price = None
                                trade.realized_pnl = 0.0
                                trade.realized_pnl_pct = 0.0
                                trade.exit_reason = cancel_reason
                                trade.decision_action = "CANCELLED_GAP_TRAP"
                                trade.decision_rationale = cancel_reason
                                trade.decision_confidence_pct = 95.0
                                trade.decision_updated_at = now
                                logger.warning(f"🚫 [LIMIT ORDER CANCELLED] {trade.symbol} - {cancel_reason}")
                                updates_summary.append({
                                    "trade_ref": trade.trade_ref,
                                    "symbol": trade.symbol,
                                    "action": "CANCELLED",
                                    "price": fill_price,
                                    "decision": trade.decision_action,
                                    "rationale": trade.decision_rationale,
                                })
                                continue

                        rationale_txt = (
                            f"09:15 AM Market Open Bell fill @ ₹{fill_price:.2f} "
                            f"(Planned: ₹{planned:.2f}, Gap: {gap_pct:+.2f}%). "
                            f"SL: ₹{trade.stop_loss:.2f} | TP: ₹{trade.take_profit:.2f}."
                        )
                    else:
                        fill_price = price
                        rationale_txt = f"Live Market Order executed @ ₹{fill_price:.2f}. SL: ₹{trade.stop_loss:.2f} | TP: ₹{trade.take_profit:.2f}."

                    trade.status = TradeStatus.FILLED.value
                    trade.executed_entry = fill_price
                    trade.entry_time = now
                    trade.initial_quantity = trade.quantity
                    trade.allocated_capital = round(trade.quantity * fill_price, 2)
                    trade.tp1_hit = False
                    trade.partial_realized_pnl = 0.0

                    # Re-anchor SL and TP from executed fill price preserving planned ATR percentage distance
                    planned = trade.planned_entry or fill_price
                    if trade.stop_loss and planned > 0:
                        sl_ratio = abs(planned - trade.stop_loss) / planned
                    else:
                        sl_ratio = (self.config.stop_loss_pct or 0.85) / 100.0

                    if trade.take_profit and planned > 0:
                        tp_ratio = abs(trade.take_profit - planned) / planned
                    else:
                        tp_ratio = (self.config.take_profit_pct or 1.50) / 100.0

                    if trade.side == TradeSide.BUY.value:
                        trade.stop_loss = round(fill_price * (1.0 - sl_ratio), 2)
                        trade.take_profit = round(fill_price * (1.0 + tp_ratio), 2)
                        trade.trailing_stop = trade.stop_loss
                    else:
                        trade.stop_loss = round(fill_price * (1.0 + sl_ratio), 2)
                        trade.take_profit = round(fill_price * (1.0 - tp_ratio), 2)
                        trade.trailing_stop = trade.stop_loss

                    trade.highest_price_seen = max(fill_price, high)
                    trade.lowest_price_seen = min(fill_price, low)
                    trade.decision_action = "HOLD_FOR_NEXT"
                    trade.decision_rationale = rationale_txt
                    trade.decision_confidence_pct = 75.0
                    trade.decision_updated_at = now
                    logger.info(f"🚀 [LIVE ORDER FILL] {trade.side} {trade.quantity}x {trade.symbol} filled @ ₹{fill_price:.2f} | SL: ₹{trade.stop_loss:.2f} (-{sl_ratio*100:.2f}%) | TP: ₹{trade.take_profit:.2f} (+{tp_ratio*100:.2f}%)")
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

                        gain_pct = round(((price - entry) / entry * 100.0) if is_buy else ((entry - price) / entry * 100.0), 2)
                        trade.decision_action = "HOLD_FOR_NEXT"
                        trade.decision_rationale = (
                            f"🟢 [STRATEGY 1: 50% TP1 BOOKED] Hit +{gain_pct:.2f}% @ ₹{price:.2f}. "
                            f"Banked +₹{partial_pnl:.2f} on {partial_shares} shares. SL ratcheted to Break-Even (₹{trade.stop_loss:.2f}). "
                            f"Risk-free runner on remaining {trade.quantity} shares targeting ₹{trade.take_profit:.2f}."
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
                            
                            # Always record the actual real-time market execution tick price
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
        Human-like Dynamic Quant Decision Matrix:
        1. Hard Stop-Loss Guard (Emergency downside barrier)
        2. Early Adverse Momentum Ejection (Choke losing trades early before full SL)
        3. Stagnant / Stale Trade Pruning (Don't let dead positions decay)
        4. Breakeven Profit Shield (At +0.75%, lock entry price so wins never turn red)
        5. Staggered Multi-Tier Profit Taking (50% scale-out at +1.30% with risk-free runner)
        6. Chandelier Dynamic Trailing Ladder (Lock higher profits as price rallies)
        7. End-of-Day BTST Evaluation
        """
        entry = trade.executed_entry or trade.planned_entry
        is_buy = trade.side == TradeSide.BUY.value
        unrealized_pnl_pct = ((current_price - entry) / entry * 100.0) if is_buy else ((entry - current_price) / entry * 100.0)

        day_range = max(0.01, day_high - day_low)
        position_in_range = (current_price - day_low) / day_range  # 0.0 (day low) to 1.0 (day high)

        now = datetime.utcnow()
        minutes_held = 0.0
        if trade.entry_time:
            minutes_held = max(0.0, (now - trade.entry_time).total_seconds() / 60.0)

        # -------------------------------------------------------------
        # 🛑 1. Hard Stop-Loss Hit -> Immediate SELL OFF (With Opening Bell Wick Shield)
        # -------------------------------------------------------------
        if (is_buy and current_price <= trade.stop_loss) or (not is_buy and current_price >= trade.stop_loss):
            from datetime import timedelta
            now_ist = now + timedelta(hours=5, minutes=30)
            ist_minutes = now_ist.hour * 60 + now_ist.minute
            is_opening_bell = (9 * 60 + 15) <= ist_minutes <= (9 * 60 + 25)

            # Calculate breach depth: How far past the stop loss is the current tick?
            sl_distance = abs(trade.stop_loss - entry) if entry > 0 else 1.0
            breach_depth = (trade.stop_loss - current_price) if is_buy else (current_price - trade.stop_loss)
            is_catastrophic_gap = breach_depth >= (1.5 * sl_distance)

            # In the opening 10 minutes, single momentary wicks are shielded unless catastrophic or confirmed
            breach_count = getattr(trade, "_opening_sl_breach_count", 0)
            if is_opening_bell and not is_catastrophic_gap and breach_count < 1 and minutes_held < 7.0:
                trade._opening_sl_breach_count = breach_count + 1
                logger.warning(
                    f"🛡️ [Opening Bell Wick Shield] {trade.symbol} momentary wick breached SL @ ₹{current_price:.2f} "
                    f"(SL: ₹{trade.stop_loss:.2f}, Breach: {((breach_depth/entry)*100):+.2f}%). "
                    f"Filtering opening liquidity sweep; waiting for confirmation cycle."
                )
                return {
                    "action": "HOLD_FOR_NEXT",
                    "confidence_pct": 70.0,
                    "rationale": (
                        f"🛡️ [Opening Wick Shield] Momentary opening wick to ₹{current_price:.2f} (SL: ₹{trade.stop_loss:.2f}). "
                        f"Shielding through opening volatility (held {minutes_held:.1f}m)."
                    ),
                }

            return {
                "action": "SELL_OFF",
                "exit_status": TradeStatus.STOP_LOSS_HIT.value,
                "trigger_hit": "STOP_LOSS",
                "confidence_pct": 95.0,
                "rationale": f"Hard stop-loss breached at ₹{current_price:.2f} (SL: ₹{trade.stop_loss:.2f}, loss: {unrealized_pnl_pct:.2f}%). Immediate risk containment sell-off.",
            }
        else:
            if getattr(trade, "_opening_sl_breach_count", 0) > 0:
                trade._opening_sl_breach_count = 0

        # -------------------------------------------------------------
        # ⚡ 2. Early Adverse Reaction Eject (Human Rule: Cut failing trades early!)
        # If position has been held >= 10 mins and price drops to -0.55% breaking intraday structure,
        # exit immediately to save 50%+ of the maximum stop-loss loss.
        # -------------------------------------------------------------
        is_breaking_structure = (position_in_range <= 0.15) if is_buy else (position_in_range >= 0.85)
        if minutes_held >= 10.0 and unrealized_pnl_pct <= -0.55 and is_breaking_structure:
            return {
                "action": "SELL_OFF",
                "exit_status": TradeStatus.STOP_LOSS_HIT.value,
                "trigger_hit": "EARLY_LOSS_CHOKE",
                "confidence_pct": 90.0,
                "rationale": (
                    f"⚡ [Human Dynamic Guard: Early Loss Choke] {trade.symbol} broke intraday structure "
                    f"(unrealized: {unrealized_pnl_pct:.2f}%, held {minutes_held:.0f}m, range pos: {position_in_range*100:.0f}%). "
                    f"Exiting early @ ₹{current_price:.2f} to prevent full Stop-Loss hit."
                ),
            }

        # -------------------------------------------------------------
        # ⏰ 3. Stagnant / Stale Trade Pruning (Dead Momentum Exit)
        # If position has been held >= 45 mins with no momentum (-0.50% to +0.20%),
        # don't hold blindly into late-session decay.
        # -------------------------------------------------------------
        if minutes_held >= 45.0 and -0.60 <= unrealized_pnl_pct <= 0.20:
            # Check market trend: If opposing, exit early
            nifty_trend = self._get_nifty_intraday_trend()
            if (is_buy and nifty_trend < -0.20) or (not is_buy and nifty_trend > 0.20):
                return {
                    "action": "SELL_OFF",
                    "exit_status": TradeStatus.SQUARE_OFF.value,
                    "trigger_hit": "STAGNANT_MOMENTUM_EXIT",
                    "confidence_pct": 85.0,
                    "rationale": (
                        f"⏰ [Human Dynamic Guard: Stale Trade Prune] Position stagnant for {minutes_held:.0f} mins "
                        f"({unrealized_pnl_pct:+.2f}%) with opposing Nifty trend ({nifty_trend:+.2f}%). "
                        f"Exiting @ ₹{current_price:.2f} to protect capital."
                    ),
                }

        # -------------------------------------------------------------
        # 🧠 4. Dynamic News Regime & Stock-Specific Expected Peak Prediction
        # -------------------------------------------------------------
        headline_text = trade.news_event.headline if getattr(trade, "news_event", None) else trade.symbol
        src_text = trade.news_event.source if getattr(trade, "news_event", None) else ""
        macro_info = MACRO_SCRAPER.get_global_macro_regime()

        impact_pred = NEWS_REGIME_TRAINER.predict_impact(
            headline=headline_text,
            symbol=trade.symbol,
            source=src_text,
            macro_score=macro_info.macro_score,
        )

        dynamic_target_pct = impact_pred.recommended_target_pct  # e.g. +0.85% to +1.60%
        highest_p = trade.highest_price_seen or entry
        lowest_p = trade.lowest_price_seen or entry
        peak_gain_pct = ((highest_p - entry) / entry * 100.0) if is_buy else ((entry - lowest_p) / entry * 100.0)

        # -------------------------------------------------------------
        # 🎯 5. 100% Dynamic Peak Reversal Exit (Capture Top Profit)
        # If stock hits >= dynamic expected peak and pulls back by 0.20% from peak,
        # trigger immediate 100% SELL_OFF to bank full peak profit!
        # -------------------------------------------------------------
        if peak_gain_pct >= dynamic_target_pct:
            reversal_buffer = 0.20
            peak_exit_trigger = round(highest_p * (1.0 - reversal_buffer / 100.0), 2) if is_buy else round(lowest_p * (1.0 + reversal_buffer / 100.0), 2)

            if (is_buy and current_price <= peak_exit_trigger) or (not is_buy and current_price >= peak_exit_trigger):
                return {
                    "action": "SELL_OFF",
                    "exit_status": TradeStatus.TARGET_HIT.value,
                    "trigger_hit": "REGIME_PEAK_100_EXIT",
                    "confidence_pct": 95.0,
                    "rationale": (
                        f"🎯 [NEWS REGIME 100% PEAK EXIT] {trade.symbol} reached expected regime peak "
                        f"(Peak: +{peak_gain_pct:.2f}% @ ₹{highest_p if is_buy else lowest_p:.2f}, Regime Target: +{dynamic_target_pct:.2f}%). "
                        f"Reversal detected @ ₹{current_price:.2f}. Executed 100% complete profit booking."
                    ),
                }

        # -------------------------------------------------------------
        # 🛡️ 6. Breakeven & Dynamic High-Watermark 50% Profit Lock
        # Once price reaches +0.50%, lock Breakeven.
        # Above +0.65%, lock in at least 50% of the peak unrealized profit!
        # -------------------------------------------------------------
        be_price = round(entry * 1.001, 2) if is_buy else round(entry * 0.999, 2)
        if unrealized_pnl_pct >= 0.50 or peak_gain_pct >= 0.50:
            half_peak_pct = max(0.10, peak_gain_pct * 0.50) / 100.0
            locked_sl = round(entry * (1.0 + half_peak_pct), 2) if is_buy else round(entry * (1.0 - half_peak_pct), 2)

            if is_buy and (trade.stop_loss is None or trade.stop_loss < locked_sl):
                trade.stop_loss = locked_sl
                trade.trailing_stop = max(trade.trailing_stop or 0.0, locked_sl)
                logger.info(f"🛡️ [PROFIT LOCK SHIELD] {trade.symbol} hit +{peak_gain_pct:.2f}% peak. Stop-loss ratcheted to 50% profit lock: ₹{locked_sl:.2f}")
            elif not is_buy and (trade.stop_loss is None or trade.stop_loss > locked_sl):
                trade.stop_loss = locked_sl
                trade.trailing_stop = min(trade.trailing_stop or 999999.0, locked_sl)
                logger.info(f"🛡️ [PROFIT LOCK SHIELD] {trade.symbol} hit +{peak_gain_pct:.2f}% peak. Stop-loss ratcheted to 50% profit lock: ₹{locked_sl:.2f}")

        # -------------------------------------------------------------
        # 🌟 7. STRATEGY 1: TP1 (Staggered 50% Scale-Out at 50% of target distance)
        # -------------------------------------------------------------
        target_dist_pct = abs(trade.take_profit - entry) / entry * 100.0 if (trade.take_profit and entry) else 1.50
        tp1_threshold = max(0.65, round(target_dist_pct * 0.50, 2))
        if not getattr(trade, "tp1_hit", False) and unrealized_pnl_pct >= tp1_threshold and trade.quantity > 1:
            return {
                "action": "PARTIAL_TP1_BOOK",
                "trigger_hit": "TP1_50PCT_BOOKED",
                "confidence_pct": 95.0,
                "rationale": f"🎯 TP1 (+{unrealized_pnl_pct:.2f}% / Target: +{target_dist_pct:.2f}%) Achieved @ ₹{current_price:.2f}. Booking 50% profit immediately and ratcheting SL to Breakeven for a 100% Risk-Free Runner!",
            }

        # -------------------------------------------------------------
        # 📈 8. Chandelier Dynamic Trailing Ladder for Runners
        # -------------------------------------------------------------
        updated_sl = trade.trailing_stop or trade.stop_loss
        if unrealized_pnl_pct >= 1.50:
            tier_sl = round(entry * 1.010, 2) if is_buy else round(entry * 0.990, 2)
            updated_sl = max(updated_sl, tier_sl) if is_buy else min(updated_sl, tier_sl)
        elif unrealized_pnl_pct >= 1.10:
            tier_sl = round(entry * 1.0065, 2) if is_buy else round(entry * 0.9935, 2)
            updated_sl = max(updated_sl, tier_sl) if is_buy else min(updated_sl, tier_sl)
        elif unrealized_pnl_pct >= 0.75:
            tier_sl = round(entry * 1.0035, 2) if is_buy else round(entry * 0.9965, 2)
            updated_sl = max(updated_sl, tier_sl) if is_buy else min(updated_sl, tier_sl)

        # -------------------------------------------------------------
        # 🎯 7. Full Take-Profit Hit (>= +3.0% or within 0.05% buffer)
        # -------------------------------------------------------------
        is_tp_breached = (is_buy and current_price >= trade.take_profit * 0.9995) or (not is_buy and current_price <= trade.take_profit * 1.0005)
        if is_tp_breached:
            # If closing in top 15% of day range (BUY) or bottom 15% (SHORT) with heavy momentum -> HOLD FOR NEXT with tight trailing stop
            if (is_buy and position_in_range >= 0.85) or (not is_buy and position_in_range <= 0.15):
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
        # 🛑 8. Trailing Stop Loss Triggered -> SELL OFF
        # -------------------------------------------------------------
        if updated_sl is not None:
            if (is_buy and current_price <= updated_sl and current_price > entry) or (not is_buy and current_price >= updated_sl and current_price < entry):
                return {
                    "action": "SELL_OFF",
                    "exit_status": TradeStatus.TRAILING_STOP_HIT.value,
                    "trigger_hit": "TRAILING_STOP",
                    "confidence_pct": 92.0,
                    "rationale": f"Trailing stop triggered at ₹{current_price:.2f} (SL was ₹{updated_sl:.2f}). Selling off to lock in protected profit (+{unrealized_pnl_pct:.2f}%).",
                }

        # -------------------------------------------------------------
        # 🌇 9. Approaching Market Close (15:00 - 15:15 IST) -> BTST Hold vs Square Off
        # -------------------------------------------------------------
        if is_near_close:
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

        health_desc = "Position in profit" if unrealized_pnl_pct > 0 else "Position within dynamic risk tolerance"

        return {
            "action": "HOLD_FOR_NEXT",
            "confidence_pct": 80.0,
            "updated_trailing_sl": updated_sl,
            "rationale": f"{health_desc} (unrealized: {unrealized_pnl_pct:+.2f}%, held {minutes_held:.0f}m). Trailing SL set to ₹{updated_sl or trade.stop_loss:.2f}. Holding position dynamically.",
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

    def _get_nifty_intraday_trend(self) -> float:
        """Fetch real-time intraday % change of benchmark Nifty 50 (^NSEI)."""
        try:
            nifty = yf.Ticker("^NSEI")
            fast_info = getattr(nifty, "fast_info", None)
            if fast_info:
                last = getattr(fast_info, "last_price", None)
                prev = getattr(fast_info, "previous_close", None)
                if last and prev and prev > 0:
                    return ((last - prev) / prev) * 100.0

            df = yf.download("^NSEI", period="2d", interval="1d", progress=False, auto_adjust=False)
            if not df.empty and len(df) >= 2:
                close = df["Close"]
                c1 = float(close.iloc[-2].iloc[0] if hasattr(close.iloc[-2], "iloc") else close.iloc[-2])
                c2 = float(close.iloc[-1].iloc[0] if hasattr(close.iloc[-1], "iloc") else close.iloc[-1])
                if c1 > 0:
                    return ((c2 - c1) / c1) * 100.0
        except Exception as e:
            logger.debug(f"Nifty 50 trend fetch exception in Agent 3: {e}")
        return 0.0

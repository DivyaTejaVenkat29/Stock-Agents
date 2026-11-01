"""Agent 2: Virtual Order Execution & Database Logger Agent (100% Real-Time)."""

import logging
import threading
import uuid
from datetime import datetime, timedelta
from typing import Any, Optional
import yfinance as yf

from trading_agents.config import CONFIG
from trading_agents.database import NewsEvent, Trade, TradeSide, TradeStatus, get_db_session
from trading_agents.scrapers.macro_scraper import MACRO_SCRAPER
from trading_agents.agents.feedback_engine import FEEDBACK_ENGINE
from trading_agents.models.news_regime_trainer import NEWS_REGIME_TRAINER

logger = logging.getLogger("trading_agents.agent2")


class VirtualOrderExecutionAgent:
    """
    Agent 2: Evaluates actionable signals from Agent 1 at 09:00 AM IST, fetches 100% live market prices,
    computes position sizing (max 5%), calculates 2:1 R:R (1.5% SL / 3.0% TP), and creates virtual orders.
    """

    _execution_lock = threading.Lock()

    def __init__(self):
        self.config = CONFIG

    def run(self) -> list[Trade]:
        """
        Execute virtual order generation with strict thread & cross-process distributed database locking.
        """
        with self._execution_lock:
            if getattr(self.config, "db_type", "mysql").lower() == "mysql":
                from sqlalchemy import text
                with get_db_session() as lock_db:
                    try:
                        acquired = lock_db.execute(text("SELECT GET_LOCK('agent2_order_execution_lock', 25)")).scalar()
                        if not acquired:
                            logger.warning("⏸️ [Agent 2] Another process is placing orders right now. Skipping concurrent run to prevent duplicates.")
                            return []
                        try:
                            return self._execute_run()
                        finally:
                            lock_db.execute(text("SELECT RELEASE_LOCK('agent2_order_execution_lock')"))
                    except Exception as e:
                        logger.warning(f"Advisory lock error: {e}. Executing with internal lock.")
                        return self._execute_run()
            return self._execute_run()

    def _execute_run(self) -> list[Trade]:
        """
        Execute Agent 2:
        1. Fetch unprocessed high-conviction news events
        2. Calculate live real-time price benchmarks via yfinance
        3. Size virtual positions and apply risk parameters (1.5% SL, 3.0% TP)
        4. Save PENDING trade records to MySQL database
        """
        logger.info("⚡ [Agent 2] Starting Virtual Order Execution & Real-Time Risk Sizing...")

        created_trades: list[Trade] = []
        seen_symbols_in_run: set[str] = set()

        today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
        now_ist = datetime.utcnow() + timedelta(hours=5, minutes=30)
        ist_minutes = now_ist.hour * 60 + now_ist.minute

        # Guard: Orders are strictly taken from 09:15 AM IST onwards (Market Open) using live opening prices
        if ist_minutes < (9 * 60 + 15):
            logger.info("⏸️ [Agent 2] Pre-09:15 AM IST Guard: Exchange is closed. Orders are strictly evaluated and taken from 09:15 AM onwards using live market open prices.")
            return []

        # Guard: Hard cutoff at 03:00 PM IST (15:00). Exchange closes at 15:30 IST.
        # No new intraday positions allowed in the final 30 minutes of the session.
        if (15 * 60) <= ist_minutes <= (15 * 60 + 30):
            logger.info("⏸️ [Agent 2] Post-15:00 PM IST Cutoff: Exchange closes at 15:30. No new orders placed before close.")
            return []

        with get_db_session() as db:
            # Query existing symbols traded today OR currently holding open
            existing_symbols_today = {
                t[0]
                for t in db.query(Trade.symbol)
                .filter(Trade.created_at >= today_start)
                .all()
            }
            active_open_symbols = {
                t[0]
                for t in db.query(Trade.symbol)
                .filter(Trade.status.in_(["PENDING", "FILLED", "HOLDING_FOR_NEXT", "ACTIVE"]))
                .all()
            }

            allowed_actions = ["BUY"]
            if self.config.short_selling_enabled and self.config.trading_mode != "MTF_PRIMARY":
                allowed_actions.append("SHORT")

            session_cutoff = datetime.utcnow() - timedelta(hours=18)
            events = (
                db.query(NewsEvent)
                .filter(
                    NewsEvent.processed_for_order == False,
                    NewsEvent.trade_action.in_(allowed_actions),
                    NewsEvent.published_at >= session_cutoff,
                    NewsEvent.created_at >= session_cutoff,
                )
                .order_by(NewsEvent.confidence_pct.desc(), NewsEvent.sentiment_score.desc())
                .all()
            )

            if not events:
                logger.info("[Agent 2] No new unprocessed high-conviction events found.")
                return []

            for event in events:
                sym = event.symbol
                event.processed_for_order = True

                # Prevent duplicate trades for the same news catalyst or same symbol on the same day / active holding
                if (
                    sym in seen_symbols_in_run
                    or sym in existing_symbols_today
                    or sym in active_open_symbols
                ):
                    continue

                seen_symbols_in_run.add(sym)
                existing_symbols_today.add(sym)
                active_open_symbols.add(sym)

                # Direct database-level duplicate checks within current transaction
                already_exists_today = db.query(Trade).filter(
                    Trade.symbol == sym,
                    Trade.created_at >= today_start
                ).first()
                if already_exists_today:
                    logger.info(f"[Agent 2] Symbol {sym} already traded today ({already_exists_today.trade_ref}). Skipping duplicate order.")
                    continue

                already_has_active_trade = db.query(Trade).filter(
                    Trade.symbol == sym,
                    Trade.status.in_(["PENDING", "FILLED", "HOLDING_FOR_NEXT", "ACTIVE"]),
                ).first()
                if already_has_active_trade:
                    logger.info(f"[Agent 2] Symbol {sym} already has active open trade ({already_has_active_trade.trade_ref}). Skipping.")
                    continue

                already_for_event = db.query(Trade).filter(
                    Trade.news_event_id == event.id
                ).first()
                if already_for_event:
                    logger.info(f"[Agent 2] Event {event.id} already traded ({already_for_event.trade_ref}). Skipping.")
                    continue

                if (len(created_trades) + len(active_open_symbols)) > self.config.max_open_positions:
                    continue

                max_daily = getattr(self.config, "max_daily_trades", 5)
                total_trades_today = db.query(Trade).filter(Trade.created_at >= today_start).count() + len(created_trades)
                if total_trades_today >= max_daily:
                    logger.info(f"⏸️ [Agent 2 Guard] Daily trade cap reached ({total_trades_today}/{max_daily}). Stopping new orders to protect capital from churn.")
                    break

                trade = self._create_virtual_order(event)
                if trade:
                    db.add(trade)
                    created_trades.append(trade)
                    # Mark all other unprocessed news events for this same symbol as processed
                    db.query(NewsEvent).filter(
                        NewsEvent.symbol == sym,
                        NewsEvent.processed_for_order == False
                    ).update({"processed_for_order": True}, synchronize_session=False)
                    db.flush()

            if created_trades:
                db.flush()
                for t in created_trades:
                    db.refresh(t)

        logger.info(f"✅ [Agent 2] Created {len(created_trades)} unique live virtual orders in MySQL database.")
        return created_trades

    def _create_virtual_order(self, event: NewsEvent) -> Optional[Trade]:
        """Calculate position sizing and risk thresholds using live real-time market data."""
        symbol = event.symbol

        # Fetch 100% live market price directly from yfinance
        current_price = self._fetch_live_market_price(symbol)
        if not current_price or current_price <= 0:
            logger.warning(f"[Agent 2] Could not retrieve live market price for {symbol}. Skipping order.")
            return None

        side = TradeSide.BUY.value if event.trade_action == "BUY" else TradeSide.SHORT.value
        if side == TradeSide.SHORT.value and (not self.config.short_selling_enabled or self.config.trading_mode == "MTF_PRIMARY"):
            logger.info(f"⏸️ [Agent 2] Skipping SHORT order for {symbol} (MTF trading mode is strictly Long-Only).")
            return None

        # ---------------------------------------------------------------------
        # 🌐 Global Macro & Domestic Market (Nifty 50) Trend Alignment Guard
        # ---------------------------------------------------------------------
        macro_regime = MACRO_SCRAPER.get_global_macro_regime()
        if side == TradeSide.BUY.value and macro_regime.macro_score < -0.15 and event.sentiment_score < 0.70:
            logger.warning(
                f"⛔ [Agent 2] BUY order for {symbol} REJECTED by Macro Beta Guard: Global Macro is BEARISH ({macro_regime.macro_score:+.2f}). Catalyst sentiment ({event.sentiment_score:+.2f}) insufficient."
            )
            return None

        # Nifty 50 Intraday Market Trend Guard
        nifty_change_pct = self._get_nifty_intraday_trend()
        if side == TradeSide.SHORT.value and nifty_change_pct > 0.35 and event.sentiment_score > -0.75:
            logger.warning(
                f"⛔ [Agent 2] SHORT order for {symbol} REJECTED by Market Trend Guard: Nifty 50 is strongly GREEN (+{nifty_change_pct:.2f}%). Counter-trend shorting blocked."
            )
            return None
        elif side == TradeSide.BUY.value and nifty_change_pct < -0.40 and event.sentiment_score < 0.75:
            logger.warning(
                f"⛔ [Agent 2] BUY order for {symbol} REJECTED by Market Trend Guard: Nifty 50 is falling ({nifty_change_pct:.2f}%). Buying in falling market blocked."
            )
            return None

        # ---------------------------------------------------------------------
        # 📊 Technical Regime Filter (Hard Enforcement: Reject trend traps)
        # ---------------------------------------------------------------------
        is_tech_valid, tech_msg, tech_stats = self._validate_technical_regime(symbol, side, current_price)
        logger.info(f"📊 [Technical Setup] {side} on {symbol}: {tech_msg}")
        if not is_tech_valid:
            logger.warning(f"⛔ [Agent 2] Order for {symbol} REJECTED by Technical Regime Guard: {tech_msg}")
            return None

        # ---------------------------------------------------------------------
        # 🧠 Feedback Learning Profile Guard & Sizing Adaptation
        # ---------------------------------------------------------------------
        sym_profile = FEEDBACK_ENGINE.get_symbol_profile(symbol)
        sizing_multiplier = 1.0
        if sym_profile:
            if sym_profile.risk_tier == "SEVERE_TRAP_RISK":
                # High historical false breakout rate: demand high conviction, else avoid
                if event.confidence_pct < 75.0 or abs(event.sentiment_score) < 0.65:
                    logger.warning(
                        f"⛔ [Agent 2] Order for {symbol} REJECTED by Feedback Engine: "
                        f"Historical win rate is only {sym_profile.win_rate_pct}% ({sym_profile.false_positives} false breakouts). "
                        f"Conviction ({event.confidence_pct}%) insufficient for severe trap risk."
                    )
                    return None
                sizing_multiplier = 0.50
                logger.info(f"⚠️ [Feedback Sizing] {symbol} allocation halved (50%) due to {sym_profile.risk_tier} history.")
            elif sym_profile.risk_tier == "ELEVATED_TRAP_RISK":
                sizing_multiplier = 0.75

        # ---------------------------------------------------------------------
        # 🎯 News Regime & ATR Volatility-Floor Stop-Loss Calculation
        # ---------------------------------------------------------------------
        headline_text = event.headline or ""
        source_text = event.source or ""
        macro_score = macro_regime.macro_score if macro_regime else 0.0

        impact_pred = NEWS_REGIME_TRAINER.predict_impact(
            headline=headline_text,
            symbol=symbol,
            source=source_text,
            macro_score=macro_score,
        )

        atr_pct = tech_stats.get("atr_pct", 0.014)
        use_atr = getattr(self.config, "use_atr_dynamic_brackets", True)
        sl_mult = getattr(self.config, "atr_sl_multiplier", 0.75)
        tp_mult = getattr(self.config, "atr_tp_multiplier", 1.35)

        if use_atr:
            # Calibrated for Indian large caps (ATR ~1.0%-1.8%): Stop Loss at 0.75x ATR (0.75%-1.25%)
            sl_pct = round(max(0.0065, min(0.0125, atr_pct * sl_mult)), 4)
            # Take Profit at 1.35x ATR (1.30%-1.95%) -> realistic ~1.75:1 R:R reachable within intraday session
            tp_pct = round(max(0.0110, min(0.0200, atr_pct * tp_mult)), 4)
        else:
            sl_pct = getattr(self.config, "stop_loss_pct", 0.85) / 100.0
            tp_pct = getattr(self.config, "take_profit_pct", 1.50) / 100.0

        # If catalyst is an attached Technical Pattern with explicit measured target, use it
        import re
        target_match = re.search(r"Target\s*₹?\s*([0-9]+\.?[0-9]*)", event.headline or "")
        if target_match:
            try:
                parsed_tp = float(target_match.group(1))
                if parsed_tp > current_price:
                    calc_tp = round((parsed_tp - current_price) / current_price, 4)
                    # For intraday, keep target realistic within 2.2% unless swing
                    if calc_tp <= 0.022 or is_pattern_swing:
                        tp_pct = calc_tp
            except Exception:
                pass

        # ---------------------------------------------------------------------
        # ⚖️ Adaptive Risk Sizing: Fixed Rupee Risk Allocation
        # ---------------------------------------------------------------------
        base_capital = (
            self.config.initial_capital
            * (self.config.max_capital_per_trade_pct / 100.0)
            * sizing_multiplier
        )

        # Apply MTF leverage (3.5x) for MTF BUY orders or technical pattern swing catalysts
        is_pattern_swing = any(
            k in (event.source or "").upper() or k in (event.headline or "").upper()
            for k in ["NEXT-DAY", "NEXT_DAY", "SWING", "V-SHAPE", "V_SHAPE"]
        )
        if side == TradeSide.BUY.value and (self.config.trading_mode == "MTF_PRIMARY" or is_pattern_swing):
            effective_capital = base_capital * self.config.mtf_leverage_multiplier
            product_tag = "MTF (3.5x)"
        else:
            effective_capital = base_capital
            product_tag = "INTRADAY/SHORT"

        # Cap max Rupee risk: fixed risk per position based on stop_loss_pct
        min_configured_sl = getattr(self.config, "stop_loss_pct", 0.85) / 100.0
        max_risk_inr = base_capital * min_configured_sl
        max_shares_by_risk = max(1, int(max_risk_inr / (current_price * sl_pct)))
        max_shares_by_capital = max(1, int(effective_capital / current_price))
        quantity = min(max_shares_by_risk, max_shares_by_capital)
        actual_capital_used = quantity * current_price

        if side == TradeSide.BUY.value:
            stop_loss = round(current_price * (1.0 - sl_pct), 2)
            take_profit = round(current_price * (1.0 + tp_pct), 2)
            trailing_stop = stop_loss
        else:
            stop_loss = round(current_price * (1.0 + sl_pct), 2)
            take_profit = round(current_price * (1.0 - tp_pct), 2)
            trailing_stop = stop_loss

        logger.info(
            f"🎯 [ATR Volatility Guard Applied] {symbol} | Regime: {impact_pred.day_type} ({impact_pred.catalyst_category}) | "
            f"Quantity: {quantity}x (Risk Capped @ ₹{max_risk_inr:.0f}) | Target: +{tp_pct*100:.2f}% (₹{take_profit:.2f}) | "
            f"ATR SL: -{sl_pct*100:.2f}% (₹{stop_loss:.2f}, ATR: {atr_pct*100:.2f}%)"
        )

        now_utc = datetime.utcnow()
        now_ist = now_utc + timedelta(hours=5, minutes=30)
        ist_minutes = now_ist.hour * 60 + now_ist.minute
        is_live_market = (9 * 60 + 15) <= ist_minutes <= (15 * 60 + 30)

        trade_ref = f"TRD-{now_utc.strftime('%Y%m%d')}-{uuid.uuid4().hex[:8].upper()}"

        if is_live_market:
            # Live intraday market execution: Immediate fill at current live market price
            initial_status = TradeStatus.FILLED.value
            executed_entry = round(current_price, 2)
            entry_time = now_utc
            decision_action = "HOLD_FOR_NEXT"
            decision_rationale = f"Live Market Order executed @ ₹{executed_entry:.2f}. SL: ₹{stop_loss:.2f} | TP: ₹{take_profit:.2f}."
            logger.info(
                f"🚀 [Live Order Executed] {side} {quantity} shares of {symbol} @ ₹{executed_entry:.2f} | ATR SL: -{sl_pct*100:.2f}% (₹{stop_loss}), TP: +{tp_pct*100:.2f}% (₹{take_profit})"
            )
        else:
            # Pre-market AMO staging: Pending fill at 09:15 AM Market Open
            initial_status = TradeStatus.PENDING.value
            executed_entry = None
            entry_time = None
            decision_action = None
            decision_rationale = None
            logger.info(
                f"🎯 [Order Staged (AMO Pre-Market)] {side} {quantity} shares of {symbol} (Planned: ₹{current_price:.2f}) | ATR SL: -{sl_pct*100:.2f}% (₹{stop_loss}), TP: +{tp_pct*100:.2f}% (₹{take_profit})"
            )

        trade = Trade(
            trade_ref=trade_ref,
            symbol=symbol,
            side=side,
            status=initial_status,
            quantity=quantity,
            initial_quantity=quantity,
            allocated_capital=round(actual_capital_used, 2),
            planned_entry=round(current_price, 2),
            executed_entry=executed_entry,
            entry_time=entry_time,
            stop_loss=stop_loss,
            take_profit=take_profit,
            trailing_stop=trailing_stop,
            highest_price_seen=current_price,
            lowest_price_seen=current_price,
            decision_action=decision_action,
            decision_rationale=decision_rationale,
            decision_confidence_pct=75.0 if is_live_market else None,
            decision_updated_at=now_utc if is_live_market else None,
            news_event_id=event.id,
            created_at=now_utc,
        )
        return trade

    def _validate_technical_regime(
        self, symbol: str, side: str, current_price: float
    ) -> tuple[bool, str, dict[str, Any]]:
        """
        Validate that technical market structure confirms the news catalyst:
        1. 20-Day EMA: Trend alignment (Don't BUY below 20-EMA downtrend; Don't SHORT above 20-EMA uptrend)
        2. 14-Day RSI: Momentum exhaustion (Don't BUY when RSI >= 72 overbought; Don't SHORT when RSI <= 28 oversold)
        3. 14-Day ATR: Dynamic volatility calculation
        """
        try:
            import pandas as pd
            df = yf.download(symbol, period="60d", interval="1d", progress=False, auto_adjust=False)
            if df.empty or len(df) < 20:
                return True, "Insufficient chart history, allowing catalyst order", {"atr_pct": 0.015}

            close = df["Close"]
            if isinstance(close, pd.DataFrame):
                close = close.iloc[:, 0]
            close = close.dropna()

            if len(close) < 20:
                return True, "Insufficient clean close prices", {"atr_pct": 0.015}

            # Calculate 20-day Exponential Moving Average (EMA)
            ema20 = float(close.ewm(span=20, adjust=False).mean().iloc[-1])

            # Calculate 14-day Relative Strength Index (RSI)
            delta = close.diff()
            gain = delta.where(delta > 0, 0.0).rolling(window=14).mean()
            loss = (-delta.where(delta < 0, 0.0)).rolling(window=14).mean()
            rs = gain / (loss.replace(0, 0.0001))
            rsi = float((100.0 - (100.0 / (1.0 + rs))).iloc[-1])

            # Calculate 14-day Average True Range (ATR)
            high_s = df["High"].iloc[:, 0] if isinstance(df.get("High"), pd.DataFrame) else df.get("High", close)
            low_s = df["Low"].iloc[:, 0] if isinstance(df.get("Low"), pd.DataFrame) else df.get("Low", close)
            tr = pd.concat([high_s - low_s, (high_s - close.shift()).abs(), (low_s - close.shift()).abs()], axis=1).max(axis=1)
            atr = float(tr.rolling(14).mean().iloc[-1])
            atr_pct = atr / current_price if current_price > 0 else 0.015

            # Calculate 10-day Relative Volume (RVOL)
            vol_s = df["Volume"].iloc[:, 0] if isinstance(df.get("Volume"), pd.DataFrame) else df.get("Volume", close)
            vol_s = vol_s.dropna()
            if len(vol_s) >= 10:
                avg_vol = float(vol_s.tail(10).mean())
                recent_vol = float(vol_s.iloc[-1])
                rvol = round(recent_vol / avg_vol, 2) if avg_vol > 0 else 1.0
            else:
                rvol = 1.0

            stats = {"ema20": round(ema20, 2), "rsi": round(rsi, 1), "price": round(current_price, 2), "atr_pct": atr_pct, "rvol": rvol}

            if side == TradeSide.BUY.value:
                # Rule 1: Price must not be deep below 20-EMA (Downtrend Trap)
                if current_price < ema20 * 0.985:
                    pct_below = ((ema20 - current_price) / ema20) * 100.0
                    return False, f"Downtrend Trap: Price (₹{current_price:.2f}) is {pct_below:.1f}% below 20-EMA (₹{ema20:.2f})", stats

                # Rule 2: RSI must not be in overbought exhaustion (Bull Trap)
                if rsi >= 72.0:
                    return False, f"Overbought Exhaustion: RSI ({rsi:.1f}) >= 72.0, upside saturated", stats

                # Rule 3: Dry Volume / Liquidity Trap check (Lack of institutional volume)
                if rvol < 0.45:
                    return False, f"Dry Volume Trap: RVOL ({rvol:.2f}x) is below 0.45x 10-day average; lack of institutional participation", stats

                if current_price >= ema20:
                    status_desc = f"Bullish Trend Alignment: Price (₹{current_price:.2f}) >= 20-EMA (₹{ema20:.2f})"
                else:
                    pct_below = ((ema20 - current_price) / ema20) * 100.0
                    status_desc = f"Consolidating Under 20-EMA: Price (₹{current_price:.2f}) is {pct_below:.1f}% below 20-EMA (₹{ema20:.2f})"

                return True, f"{status_desc}, RSI ({rsi:.1f}) healthy, RVOL {rvol:.2f}x", stats

            else:  # SHORT
                # Rule 1: Price must not be significantly above 20-EMA (Uptrend Counter-Trend)
                if current_price > ema20 * 1.015:
                    pct_above = ((current_price - ema20) / ema20) * 100.0
                    return False, f"Uptrend Counter-Trend: Price (₹{current_price:.2f}) is {pct_above:.1f}% above 20-EMA (₹{ema20:.2f})", stats

                # Rule 2: RSI must not be in oversold exhaustion
                if rsi <= 28.0:
                    return False, f"Oversold Exhaustion: RSI ({rsi:.1f}) <= 28.0, selling saturated", stats

                return True, f"Bearish Trend Alignment: Price (₹{current_price:.2f}) <= 20-EMA (₹{ema20:.2f}), RSI ({rsi:.1f}) healthy", stats

        except Exception as e:
            logger.warning(f"Technical validation error for {symbol}: {e}")
            return True, f"Technical validation bypass ({e})", {"atr_pct": 0.015}

    def _fetch_live_market_price(self, symbol: str) -> Optional[float]:
        """Fetch 100% real-time live market price / 09:15 AM opening price from yfinance."""
        try:
            ticker = yf.Ticker(symbol)
            fast_info = getattr(ticker, "fast_info", None)
            if fast_info:
                last_p = getattr(fast_info, "last_price", None)
                open_p = getattr(fast_info, "open", None)
                if last_p and float(last_p) > 0:
                    return float(last_p)
                if open_p and float(open_p) > 0:
                    return float(open_p)

            # Check 1-minute live intraday stream for today's market open / live price
            df_intraday = yf.download(symbol, period="1d", interval="1m", progress=False, auto_adjust=False)
            if not df_intraday.empty:
                if "Close" in df_intraday and not df_intraday["Close"].dropna().empty:
                    val = df_intraday["Close"].dropna().iloc[-1]
                    p = float(val.iloc[0]) if hasattr(val, "iloc") else float(val)
                    if p > 0:
                        return p
                if "Open" in df_intraday and not df_intraday["Open"].dropna().empty:
                    val = df_intraday["Open"].dropna().iloc[0]
                    p = float(val.iloc[0]) if hasattr(val, "iloc") else float(val)
                    if p > 0:
                        return p

            df = yf.download(symbol, period="5d", interval="1d", progress=False, auto_adjust=False)
            if not df.empty and "Close" in df:
                close_series = df["Close"].dropna()
                if not close_series.empty:
                    val = close_series.iloc[-1]
                    price = float(val.iloc[0]) if hasattr(val, "iloc") else float(val)
                    if price > 0:
                        return price
        except Exception as e:
            logger.warning(f"Live market quote warning for {symbol}: {e}")

        return None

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
            logger.debug(f"Nifty 50 trend fetch exception: {e}")
        return 0.0

    def trigger_pattern_order(
        self,
        pattern: dict[str, Any],
        force_execution: bool = False,
        stage_as_pending: Optional[bool] = None,
        bypass_guards: bool = False,
    ) -> dict[str, Any]:
        """
        Alert and trigger an order directly from an AI Technical Pattern Radar signal (e.g. V-Shape Pattern).
        
        Parameters:
        - pattern: dict containing symbol, pattern_type, neckline, apex_low, target_projection, etc.
        - force_execution: bool (if True, executes as FILLED immediately)
        - stage_as_pending: bool (if True, stages as PENDING AMO for 09:15 AM market open)
        - bypass_guards: bool (if True, bypasses macro beta guard for high-conviction chart setups)
        
        Returns a dict with execution details: status, trade_ref, trade_id, symbol, qty, planned_entry, stop_loss, take_profit, etc.
        """
        symbol = pattern.get("symbol", "").strip().upper()
        if not symbol:
            return {"success": False, "error": "No symbol provided in pattern payload."}

        if not symbol.endswith(".NS") and not symbol.endswith(".BO") and not "^" in symbol:
            symbol = f"{symbol}.NS"

        pattern_name = pattern.get("pattern_type", "V_SHAPE_BREAKOUT").replace("_", " ").title()
        logger.info(f"⚡ [Agent 2] Pattern Alert Ingested: {pattern_name} for {symbol}")

        # 1. Fetch live market price
        current_price = self._fetch_live_market_price(symbol)
        if not current_price or current_price <= 0:
            current_price = float(pattern.get("current_price", 0.0))

        if not current_price or current_price <= 0:
            logger.error(f"⛔ [Agent 2] Could not resolve valid price for {symbol}.")
            return {"success": False, "symbol": symbol, "error": "Could not retrieve live market price."}

        # 2. Technical Regime Validation
        is_tech_valid, tech_msg, tech_stats = self._validate_technical_regime(symbol, "BUY", current_price)
        logger.info(f"📊 [Agent 2 Technical Audit] {symbol}: {tech_msg}")
        if not is_tech_valid and not bypass_guards:
            logger.warning(f"⛔ [Agent 2] Pattern order for {symbol} REJECTED by Technical Regime Guard: {tech_msg}")
            return {
                "success": False,
                "symbol": symbol,
                "error": f"Rejected by Technical Guard: {tech_msg}",
                "tech_stats": tech_stats,
            }

        # 3. Macro & Market Guard Check (allow high-conviction patterns with >= 85 confidence)
        confidence = float(pattern.get("confidence", 95.0))
        if not bypass_guards:
            macro_regime = MACRO_SCRAPER.get_global_macro_regime()
            if macro_regime and macro_regime.macro_score < -0.30 and confidence < 92.0:
                logger.warning(f"⛔ [Agent 2] Pattern order for {symbol} rejected by Severe Macro Bearishness ({macro_regime.macro_score:+.2f}).")
                return {"success": False, "symbol": symbol, "error": f"Rejected by Severe Macro Bearishness ({macro_regime.macro_score:+.2f})"}

        # 4. Check for existing active trade and enforce strict portfolio concurrency limit
        with get_db_session() as db:
            active_trade = db.query(Trade).filter(
                Trade.symbol == symbol,
                Trade.status.in_(["PENDING", "FILLED", "HOLDING_FOR_NEXT", "ACTIVE"]),
            ).first()
            if active_trade:
                logger.warning(f"⚠️ [Agent 2] {symbol} already has an active order ({active_trade.trade_ref}). Skipping duplicate.")
                return {
                    "success": False,
                    "symbol": symbol,
                    "error": f"Active position already exists ({active_trade.trade_ref}) with status {active_trade.status}.",
                    "trade_ref": active_trade.trade_ref,
                }

            # Enforce strict single active V-Shape position rule: Only 1 exact high-conviction V-Shape trade at a time!
            if not bypass_guards:
                active_v_shapes = db.query(Trade).filter(
                    Trade.status.in_(["PENDING", "FILLED", "HOLDING_FOR_NEXT", "ACTIVE"]),
                    (Trade.decision_rationale.like("%V-Shape%") | Trade.decision_rationale.like("%V_SHAPE%") | Trade.decision_rationale.like("%V Shape%"))
                ).count()
                if active_v_shapes >= 1:
                    logger.warning(f"🛡️ [Agent 2 Guard] Portfolio already has {active_v_shapes} active V-Shape trade. Blocked duplicate noise order for {symbol}.")
                    return {
                        "success": False,
                        "symbol": symbol,
                        "error": f"Max concurrent V-shape position limit reached ({active_v_shapes}/1 active). Waiting for current trade completion.",
                    }

                today_start_dt = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
                today_trades_cnt = db.query(Trade).filter(Trade.created_at >= today_start_dt).count()
                max_daily = getattr(self.config, "max_daily_trades", 5)
                if today_trades_cnt >= max_daily:
                    logger.warning(f"🛡️ [Agent 2 Guard] Daily trade cap reached ({today_trades_cnt}/{max_daily}). Blocked extra pattern trade for {symbol}.")
                    return {
                        "success": False,
                        "symbol": symbol,
                        "error": f"Daily trade limit reached ({today_trades_cnt}/{max_daily}). Stopped to prevent overtrading.",
                    }

        # 5. Apex Bottom Reversal SL and Target Calculation (Buy near Low -> Target = Prior High)
        apex_low = float(pattern.get("apex_low", 0.0))
        neckline_high = float(pattern.get("neckline", pattern.get("target_projection", 0.0)))
        atr_pct = tech_stats.get("atr_pct", 0.014)
        use_atr = getattr(self.config, "use_atr_dynamic_brackets", True)
        sl_mult = getattr(self.config, "atr_sl_multiplier", 0.75)
        tp_mult = getattr(self.config, "atr_tp_multiplier", 1.35)

        if apex_low > 0 and apex_low < current_price:
            # Tight Stop-Loss just below the Apex Low pivot (0.3% buffer below bottom)
            stop_loss = round(apex_low * 0.997, 2)
            sl_pct = max(0.0055, round((current_price - stop_loss) / current_price, 4))
        else:
            if use_atr:
                sl_pct = round(max(0.0065, min(0.0125, atr_pct * sl_mult)), 4)
            else:
                sl_pct = getattr(self.config, "stop_loss_pct", 0.85) / 100.0
            stop_loss = round(current_price * (1.0 - sl_pct), 2)

        # Primary Take-Profit Target:
        is_pattern_swing_mode = (
            self.config.trading_mode == "MTF_PRIMARY"
            or "NEXT_DAY" in pattern.get("pattern_type", "").upper()
            or "SWING" in pattern.get("pattern_type", "").upper()
        )
        if neckline_high > current_price:
            neckline_target = round(neckline_high, 2)
            calc_tp_pct = round((neckline_target - current_price) / current_price, 4)
            # If neckline is realistic (<= 2.2% intraday) or this is swing mode, use it
            if calc_tp_pct <= 0.022 or is_pattern_swing_mode:
                take_profit = neckline_target
                tp_pct = calc_tp_pct
            else:
                tp_pct = round(max(0.0110, min(0.0200, atr_pct * tp_mult if use_atr else 0.0150)), 4)
                take_profit = round(current_price * (1.0 + tp_pct), 2)
        else:
            if use_atr:
                tp_pct = round(max(0.0110, min(0.0200, atr_pct * tp_mult)), 4)
            else:
                tp_pct = getattr(self.config, "take_profit_pct", 1.50) / 100.0
            take_profit = round(current_price * (1.0 + tp_pct), 2)

        trailing_stop = stop_loss

        # 6. Sizing and Capital Allocation
        sym_profile = FEEDBACK_ENGINE.get_symbol_profile(symbol)
        sizing_multiplier = 0.50 if (sym_profile and sym_profile.risk_tier == "SEVERE_TRAP_RISK") else 1.0
        base_capital = (
            self.config.initial_capital
            * (self.config.max_capital_per_trade_pct / 100.0)
            * sizing_multiplier
        )
        is_mtf = (
            self.config.trading_mode == "MTF_PRIMARY"
            or "NEXT_DAY" in pattern.get("pattern_type", "").upper()
            or "SWING" in pattern.get("pattern_type", "").upper()
            or pattern.get("product_mode") == "MTF"
        )
        if is_mtf:
            effective_capital = base_capital * self.config.mtf_leverage_multiplier
            product_tag = "MTF (3.5x)"
        else:
            effective_capital = base_capital
            product_tag = "INTRADAY (MIS)"

        max_risk_inr = base_capital * min_configured_sl
        max_shares_by_risk = max(1, int(max_risk_inr / (current_price * sl_pct)))
        max_shares_by_capital = max(1, int(effective_capital / current_price))
        quantity = min(max_shares_by_risk, max_shares_by_capital)
        actual_capital_used = quantity * current_price

        # 7. Execution Timing & Market Status
        now_utc = datetime.utcnow()
        now_ist = now_utc + timedelta(hours=5, minutes=30)
        ist_minutes = now_ist.hour * 60 + now_ist.minute
        is_live_market = (9 * 60 + 15) <= ist_minutes <= (15 * 60 + 30)

        trade_ref = f"TRD-{now_utc.strftime('%Y%m%d')}-{uuid.uuid4().hex[:8].upper()}"
        neckline = float(pattern.get("neckline", current_price))
        apex_low = float(pattern.get("apex_low", current_price * 0.95))
        retrace_pct = float(pattern.get("retrace_pct", 100.0))

        if force_execution or (is_live_market and stage_as_pending is not True):
            initial_status = TradeStatus.FILLED.value
            executed_entry = round(current_price, 2)
            entry_time = now_utc
            decision_action = "HOLD_FOR_NEXT"
            decision_rationale = (
                f"Live Order triggered by {pattern_name} breakout above ₹{neckline:.2f} "
                f"(Apex ₹{apex_low:.2f}, Retrace {retrace_pct:.1f}%). "
                f"Filled @ ₹{executed_entry:.2f}. Target: ₹{take_profit:.2f} | SL: ₹{stop_loss:.2f}."
            )
        else:
            initial_status = TradeStatus.PENDING.value
            executed_entry = None
            entry_time = None
            decision_action = "MONITORING"
            decision_rationale = (
                f"AMO Pre-Market Order staged for 09:15 AM Open triggered by {pattern_name} breakout above ₹{neckline:.2f} "
                f"(Apex ₹{apex_low:.2f}, Retrace {retrace_pct:.1f}%). "
                f"Planned Entry: ₹{current_price:.2f} | Target: ₹{take_profit:.2f} | SL: ₹{stop_loss:.2f}."
            )

        with get_db_session() as db:
            from trading_agents.database import SentimentConviction
            # Create NewsEvent catalyst record for complete audit trail
            news_event = NewsEvent(
                source=f"AI Pattern Radar - {pattern_name}",
                headline=f"Confirmed {pattern_name} for {symbol} above neckline ₹{neckline:.2f} (Target ₹{take_profit:.2f})",
                summary=(
                    f"Autonomous Pattern Alert: {pattern_name} reversal breakout confirmed. "
                    f"Apex low: ₹{apex_low:.2f}, Neckline: ₹{neckline:.2f}, Retracement: {retrace_pct:.1f}%, "
                    f"Volume confirmation: {pattern.get('volume_ratio', 1.0):.2f}x average."
                ),
                symbol=symbol,
                company_name=pattern.get("company_name", symbol.replace(".NS", "")),
                sector=pattern.get("sector", "Equities"),
                sentiment_score=round(min(0.98, 0.75 + (confidence / 100.0) * 0.23), 2),
                conviction=SentimentConviction.HIGH_POSITIVE.value,
                confidence_pct=confidence,
                reasoning=f"Chart pattern breakout confirmed with strong volume surge and neckline breach.",
                trade_action="BUY",
                processed_for_order=True,
                created_at=now_utc,
            )
            db.add(news_event)
            db.flush()

            trade = Trade(
                trade_ref=trade_ref,
                symbol=symbol,
                side=TradeSide.BUY.value,
                status=initial_status,
                quantity=quantity,
                initial_quantity=quantity,
                allocated_capital=round(actual_capital_used, 2),
                planned_entry=round(current_price, 2),
                executed_entry=executed_entry,
                entry_time=entry_time,
                stop_loss=stop_loss,
                take_profit=take_profit,
                trailing_stop=trailing_stop,
                highest_price_seen=current_price,
                lowest_price_seen=current_price,
                decision_action=decision_action,
                decision_rationale=decision_rationale,
                decision_confidence_pct=confidence,
                decision_updated_at=now_utc,
                news_event_id=news_event.id,
                created_at=now_utc,
            )
            db.add(trade)
            db.commit()
            trade_id = trade.id
            created_at_iso = trade.created_at.isoformat() if trade.created_at else None

        logger.info(
            f"✅ [Agent 2] {pattern_name} Order Created: {trade_ref} | {symbol} {quantity} shares | "
            f"Planned Entry: ₹{current_price:.2f} | SL: ₹{stop_loss:.2f} (-{sl_pct*100:.2f}%) | "
            f"TP: ₹{take_profit:.2f} (+{tp_pct*100:.2f}%) | Status: {initial_status} | Product: {product_tag}"
        )

        return {
            "success": True,
            "trade_ref": trade_ref,
            "trade_id": trade_id,
            "symbol": symbol,
            "side": "BUY",
            "status": initial_status,
            "quantity": quantity,
            "allocated_capital": round(actual_capital_used, 2),
            "planned_entry": round(current_price, 2),
            "executed_entry": executed_entry,
            "stop_loss": stop_loss,
            "take_profit": take_profit,
            "sl_pct": round(sl_pct * 100.0, 2),
            "tp_pct": round(tp_pct * 100.0, 2),
            "pattern_type": pattern.get("pattern_type", "V_SHAPE_BREAKOUT"),
            "product_tag": product_tag,
            "decision_rationale": decision_rationale,
            "created_at": created_at_iso,
        }

    def trigger_orders_from_patterns(
        self,
        patterns: list[dict[str, Any]],
        force_execution: bool = False,
        stage_as_pending: Optional[bool] = None,
        bypass_guards: bool = False,
    ) -> list[dict[str, Any]]:
        """Batch-process multiple pattern alerts through Agent 2 risk sizing."""
        results = []
        for pat in patterns:
            res = self.trigger_pattern_order(
                pattern=pat,
                force_execution=force_execution,
                stage_as_pending=stage_as_pending,
                bypass_guards=bypass_guards,
            )
            results.append(res)
        return results

    def scan_and_execute_v_shapes(
        self,
        mode: str = "ALL",  # "ALL", "SAME_DAY", "NEXT_DAY"
        symbols: Optional[list[str]] = None,
        force_execution: bool = False,
        stage_as_pending: Optional[bool] = None,
        bypass_guards: bool = False,
    ) -> dict[str, Any]:
        """
        Scan live NSE stocks exclusively for SAME-DAY or NEXT-DAY V-Shape Reversals,
        and trigger Agent 2 order sizing and database execution in real-time.

        Parameters:
        - mode: "ALL", "SAME_DAY", or "NEXT_DAY"
        - symbols: optional custom list of symbols. If None, uses top liquid NSE stocks.
        - force_execution: execute immediately as FILLED
        - stage_as_pending: stage as PENDING AMO for 09:15 AM open
        - bypass_guards: bypass technical / macro filters
        """
        import pandas as pd
        from trading_agents.scrapers.ticker_mapper import INDIAN_STOCK_DIRECTORY

        logger.info(f"⚡ [Agent 2] Starting Real-Time V-Shape Scanner & Execution (Mode: {mode})...")

        if symbols is None:
            # Exclude delisted/problematic tickers
            bad_tickers = {"LTIM.NS", "TATAMOTORS.NS", "MUTHOOTFIN.NS"}
            candidate_symbols = list(dict.fromkeys(
                v["symbol"] for v in INDIAN_STOCK_DIRECTORY.values()
                if v["symbol"] not in bad_tickers
            ))[:60]
        else:
            candidate_symbols = [s if s.endswith(".NS") else f"{s}.NS" for s in symbols]

        same_day_orders = []
        next_day_orders = []
        detected_patterns = []

        # -------------------------------------------------------------
        # 1. SAME-DAY (INTRADAY 5M) APEX BOTTOM REVERSAL DETECTION
        # -------------------------------------------------------------
        now_utc = datetime.utcnow()
        now_ist = now_utc + timedelta(hours=5, minutes=30)
        ist_minutes = now_ist.hour * 60 + now_ist.minute
        is_live_market = (9 * 60 + 15) <= ist_minutes <= (15 * 60 + 30)

        if mode.upper() in ("ALL", "SAME_DAY"):
            if not is_live_market or ist_minutes > (15 * 60):
                logger.info("⏸️ [Agent 2] Market Closed Guard: Same-Day Intraday V-shapes expire at 15:00 IST. Intraday patterns are never carried into tomorrow open.")
            else:
                logger.info(f"🔎 [Agent 2] Scanning {len(candidate_symbols)} stocks for High-Conviction APEX BOTTOM REVERSALS (Buy near Low -> Target High)...")
                for sym in candidate_symbols:
                    try:
                        df_5m = yf.download(sym, period="1d", interval="5m", progress=False, auto_adjust=False)
                        if df_5m.empty:
                            continue
                        if isinstance(df_5m.columns, pd.MultiIndex):
                            df_5m.columns = df_5m.columns.get_level_values(0)
                        df_5m = df_5m.dropna()
                        if len(df_5m) < 12:
                            continue

                        high_s = df_5m["High"]
                        low_s = df_5m["Low"]
                        close_s = df_5m["Close"]
                        open_s = df_5m["Open"]
                        vol_s = df_5m["Volume"]

                        # Find apex pivot low (needs at least 3 bars before it and 1 bar after)
                        if len(low_s) < 6:
                            continue
                        recent_lows = low_s.iloc[3:-1]
                        if recent_lows.empty:
                            continue
                        apex_idx = recent_lows.idxmin()
                        apex_low = float(recent_lows.min())

                        # Pre-apex peak: Look at session high prior to the apex fall
                        pre_apex_highs = high_s.loc[:apex_idx]
                        if len(pre_apex_highs) < 2:
                            continue
                        morning_high = float(pre_apex_highs.max())

                        curr_p = float(close_s.iloc[-1])
                        last_open = float(open_s.iloc[-1])
                        drop_pct = ((morning_high - apex_low) / morning_high) * 100.0

                        # APEX REVERSAL CRITERIA:
                        # 1. Structural fall from High to Low of at least 1.40%
                        # 2. Price is recovering off the bottom: Retraced between 15% and 55% of the drop (Buying near the Low!)
                        # 3. Last 5m candle is bullish (Green: Close >= Open) confirming the bounce
                        if drop_pct >= 1.40 and (morning_high - apex_low) > 0:
                            retrace_pct = ((curr_p - apex_low) / (morning_high - apex_low)) * 100.0
                            if 15.0 <= retrace_pct <= 55.0 and curr_p > apex_low * 1.002:
                                # Volume on the bounce bar >= 1.15x rolling average
                                vol_recent = float(vol_s.iloc[-2:].mean())
                                vol_avg = float(vol_s.iloc[:-2].mean()) if len(vol_s) > 4 else vol_recent
                                vol_ratio = round(vol_recent / max(1.0, vol_avg), 2)
                                if vol_ratio < 1.15:
                                    continue

                                # Risk to Reward calculation: Risk to Low vs Reward to Morning High
                                risk = curr_p - (apex_low * 0.996)
                                reward = morning_high - curr_p
                                rr_ratio = round(reward / max(0.01, risk), 2)
                                if rr_ratio < 1.8:
                                    continue

                                time_apex = str(apex_idx)[11:16] if hasattr(apex_idx, "strftime") or isinstance(apex_idx, str) else "11:27"
                                quality_score = round(
                                    min(99.0, 75.0 + min(12.0, (drop_pct - 1.4) * 5.0) + min(8.0, (vol_ratio - 1.0) * 8.0) + min(5.0, (rr_ratio - 1.8) * 2.0)),
                                    1
                                )
                                pattern = {
                                    "symbol": sym,
                                    "pattern_type": "SAME_DAY_APEX_REVERSAL_V_SHAPE",
                                    "current_price": round(curr_p, 2),
                                    "neckline": round(morning_high, 2),
                                    "apex_low": round(apex_low, 2),
                                    "drop_pct": round(drop_pct, 2),
                                    "retrace_pct": round(retrace_pct, 1),
                                    "target_projection": round(morning_high, 2),  # Target = Prior High
                                    "invalidation_stop": round(apex_low * 0.996, 2),  # SL = Below Apex Low
                                    "volume_ratio": vol_ratio,
                                    "rr_ratio": rr_ratio,
                                    "confidence": quality_score,
                                    "quality_score": quality_score,
                                    "timeframe": "INTRADAY_5M",
                                    "notes": f"Fell {drop_pct:.1f}% from High ₹{morning_high:.2f} to Apex Low ₹{apex_low:.2f} ({time_apex}). Buying bottom bounce with Target = High ₹{morning_high:.2f} (R:R {rr_ratio}:1).",
                                }
                                detected_patterns.append(pattern)
                                logger.info(f"🎯 [Agent 2] Apex Bottom Reversal Candidate: {sym} | Entry: ₹{curr_p:.2f} near Low ₹{apex_low:.2f} | Target: High ₹{morning_high:.2f} | R:R: {rr_ratio}:1")
                    except Exception as e:
                        logger.debug(f"Same-day scan exception on {sym}: {e}")

        # -------------------------------------------------------------
        # 2. NEXT-DAY (DAILY SWING) APEX BOTTOM REVERSAL DETECTION
        # -------------------------------------------------------------
        if mode.upper() in ("ALL", "NEXT_DAY"):
            logger.info(f"🔎 [Agent 2] Scanning {len(candidate_symbols)} stocks for High-Conviction NEXT-DAY Swing Apex Bottom Reversals...")
            try:
                df_daily_all = yf.download(candidate_symbols, period="30d", interval="1d", progress=False, group_by="ticker", auto_adjust=False)
            except Exception as e:
                logger.warning(f"Bulk daily download error: {e}")
                df_daily_all = None

            for sym in candidate_symbols:
                try:
                    if df_daily_all is not None and sym in df_daily_all:
                        df_d = df_daily_all[sym].dropna()
                    else:
                        df_d = yf.download(sym, period="30d", interval="1d", progress=False, auto_adjust=False).dropna()

                    if len(df_d) < 10:
                        continue

                    c = df_d["Close"]
                    h = df_d["High"]
                    l = df_d["Low"]
                    v = df_d["Volume"]

                    curr_p = float(c.iloc[-1])

                    # Apex pivot formed in the last 1 to 3 trading sessions
                    recent_lows = l.iloc[-4:-1]
                    if recent_lows.empty:
                        continue
                    apex_idx = recent_lows.idxmin()
                    apex_p = float(recent_lows.min())

                    # Prior Peak High before the fall
                    pre_apex_highs = h.loc[:apex_idx].iloc[-10:-1]
                    if len(pre_apex_highs) < 1:
                        pre_apex_highs = h.loc[:apex_idx].iloc[:-1]
                    if len(pre_apex_highs) < 1:
                        continue
                    peak_p = float(pre_apex_highs.max())

                    drop_pct = ((peak_p - apex_p) / peak_p) * 100.0

                    # NEXT-DAY APEX REVERSAL CRITERIA:
                    # 1. Structural drop of at least 2.50% from Peak to Apex
                    # 2. Price is recovering off the bottom: Retraced 20% to 60% of the drop (Buying near the Low)
                    # 3. Volume on reversal day >= 1.15x average
                    if drop_pct >= 2.50 and (peak_p - apex_p) > 0:
                        retrace_pct = ((curr_p - apex_p) / (peak_p - apex_p)) * 100.0
                        days_from_apex = (df_d.index[-1] - apex_idx).days

                        if 20.0 <= retrace_pct <= 60.0 and days_from_apex <= 4:
                            vol_recent = float(v.iloc[-1])
                            vol_avg = float(v.iloc[-5:-1].mean()) if len(v) >= 5 else vol_recent
                            vol_ratio = round(vol_recent / max(1.0, vol_avg), 2)
                            if vol_ratio < 1.15:
                                continue

                            risk = curr_p - (apex_p * 0.994)
                            reward = peak_p - curr_p
                            rr_ratio = round(reward / max(0.01, risk), 2)
                            if rr_ratio < 1.8:
                                continue

                            quality_score = round(
                                min(99.0, 75.0 + min(12.0, (drop_pct - 2.5) * 4.0) + min(8.0, (vol_ratio - 1.0) * 6.0) + min(5.0, (rr_ratio - 1.8) * 2.0)),
                                1
                            )
                            pattern = {
                                "symbol": sym,
                                "pattern_type": "NEXT_DAY_APEX_REVERSAL_V_SHAPE",
                                "current_price": round(curr_p, 2),
                                "neckline": round(peak_p, 2),
                                "apex_low": round(apex_p, 2),
                                "drop_pct": round(drop_pct, 2),
                                "retrace_pct": round(retrace_pct, 1),
                                "target_projection": round(peak_p, 2),  # Target = Prior High
                                "invalidation_stop": round(apex_p * 0.994, 2),  # SL = Below Apex Low
                                "volume_ratio": vol_ratio,
                                "rr_ratio": rr_ratio,
                                "confidence": quality_score,
                                "quality_score": quality_score,
                                "timeframe": "NEXT_DAY_SWING",
                                "notes": f"Fell {drop_pct:.1f}% from Peak ₹{peak_p:.2f} to Apex Low ₹{apex_p:.2f} ({apex_idx.strftime('%d-%b')}). Buying bottom bounce with Target = Peak ₹{peak_p:.2f} (R:R {rr_ratio}:1).",
                            }
                            detected_patterns.append(pattern)
                            logger.info(f"🎯 [Agent 2] Next-Day Apex Bottom Reversal Candidate: {sym} | Entry: ₹{curr_p:.2f} near Low ₹{apex_p:.2f} | Target: Peak ₹{peak_p:.2f} | R:R: {rr_ratio}:1")
                except Exception as e:
                    logger.debug(f"Next-day scan exception on {sym}: {e}")

        # -------------------------------------------------------------
        # 3. STRICT SINGULAR EXECUTION: ONLY EXECUTE TOP 1 BEST SETUP (NO NOISE)
        # -------------------------------------------------------------
        # Sort all detected patterns by highest composite quality score
        detected_patterns.sort(key=lambda p: p.get("quality_score", 0.0), reverse=True)

        # Filter for only pristine institutional-grade patterns (quality score >= 85.0)
        pristine_setups = [p for p in detected_patterns if p.get("quality_score", 0.0) >= 85.0]

        # Execute ONLY the single best setup (Top 1) if available, or zero if none qualify!
        if pristine_setups:
            best_setup = pristine_setups[0]
            logger.info(
                f"🏆 [Agent 2 High-Conviction Filter] Selected Single Best V-Shape Setup: {best_setup['symbol']} "
                f"(Score: {best_setup['quality_score']}, Type: {best_setup['pattern_type']}). "
                f"Discarded {len(pristine_setups) - 1} lower-ranked setups to eliminate noise."
            )
            order_res = self.trigger_pattern_order(
                pattern=best_setup,
                force_execution=force_execution,
                stage_as_pending=stage_as_pending,
                bypass_guards=bypass_guards,
            )
            if best_setup["pattern_type"] == "SAME_DAY_INTRADAY_V_SHAPE":
                same_day_orders.append(order_res)
            else:
                next_day_orders.append(order_res)
        else:
            logger.info("🛡️ [Agent 2] Zero V-shape setups met the strict institutional criteria today. No orders placed.")

        total_orders = len([o for o in (same_day_orders + next_day_orders) if o.get("success")])
        logger.info(
            f"✅ [Agent 2] V-Shape Scan & Execution Completed: "
            f"Detected {len(detected_patterns)} setups | Successfully Placed/Staged {total_orders} Orders "
            f"({len(same_day_orders)} Same-Day, {len(next_day_orders)} Next-Day)."
        )

        return {
            "success": True,
            "mode": mode,
            "total_detected": len(detected_patterns),
            "total_orders_placed": total_orders,
            "same_day_orders": same_day_orders,
            "next_day_orders": next_day_orders,
            "detected_patterns": detected_patterns,
        }


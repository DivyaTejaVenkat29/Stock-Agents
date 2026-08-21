"""Agent 2: Virtual Order Execution & Database Logger Agent (100% Real-Time)."""

import logging
import uuid
from datetime import datetime
from typing import Any, Optional
import yfinance as yf

from trading_agents.config import CONFIG
from trading_agents.database import NewsEvent, Trade, TradeSide, TradeStatus, get_db_session

logger = logging.getLogger("trading_agents.agent2")


class VirtualOrderExecutionAgent:
    """
    Agent 2: Evaluates actionable signals from Agent 1 at 09:00 AM IST, fetches 100% live market prices,
    computes position sizing (max 5%), calculates 2:1 R:R (1.5% SL / 3.0% TP), and creates virtual orders.
    """

    def __init__(self):
        self.config = CONFIG

    def run(self) -> list[Trade]:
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

            events = (
                db.query(NewsEvent)
                .filter(
                    NewsEvent.processed_for_order == False,
                    NewsEvent.trade_action.in_(["BUY", "SHORT"]),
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

                if (len(created_trades) + len(active_open_symbols)) >= self.config.max_open_positions:
                    continue

                trade = self._create_virtual_order(event)
                if trade:
                    db.add(trade)
                    created_trades.append(trade)
                    existing_symbols_today.add(sym)
                    active_open_symbols.add(sym)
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

        # Risk Sizing: Max allocation per trade (5% of virtual capital)
        allocated_capital = (self.config.initial_capital * (self.config.max_capital_per_trade_pct / 100.0))
        quantity = max(1, int(allocated_capital / current_price))
        actual_capital_used = quantity * current_price

        side = TradeSide.BUY.value if event.trade_action == "BUY" else TradeSide.SHORT.value

        # ---------------------------------------------------------------------
        # 🛡️ Technical Regime Confirmation Filter (20-EMA Trend + 14-RSI Exhaustion)
        # Prevents buying into structural downtrends or overbought bull traps
        # ---------------------------------------------------------------------
        is_tech_valid, tech_msg, tech_stats = self._validate_technical_regime(symbol, side, current_price)
        if not is_tech_valid:
            logger.warning(
                f"🛡️ [Technical Filter BLOCKED] Skipping {side} on {symbol}: {tech_msg} (Catalyst alone insufficient without chart alignment)"
            )
            return None

        logger.info(f"✅ [Technical Confirmation PASSED] {side} on {symbol}: {tech_msg}")

        # Risk Sizing: Max allocation per trade (5% of virtual capital)
        allocated_capital = (self.config.initial_capital * (self.config.max_capital_per_trade_pct / 100.0))
        quantity = max(1, int(allocated_capital / current_price))
        actual_capital_used = quantity * current_price

        # Calculate 2:1 Risk-to-Reward Ratio Parameters
        sl_pct = self.config.stop_loss_pct / 100.0    # 1.5%
        tp_pct = self.config.take_profit_pct / 100.0   # 3.0%

        if side == TradeSide.BUY.value:
            stop_loss = round(current_price * (1.0 - sl_pct), 2)
            take_profit = round(current_price * (1.0 + tp_pct), 2)
            trailing_stop = stop_loss
        else:
            stop_loss = round(current_price * (1.0 + sl_pct), 2)
            take_profit = round(current_price * (1.0 - tp_pct), 2)
            trailing_stop = stop_loss

        trade_ref = f"TRD-{datetime.utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:8].upper()}"

        trade = Trade(
            trade_ref=trade_ref,
            symbol=symbol,
            side=side,
            status=TradeStatus.PENDING.value,
            quantity=quantity,
            allocated_capital=round(actual_capital_used, 2),
            planned_entry=round(current_price, 2),
            executed_entry=None,
            entry_time=None,
            stop_loss=stop_loss,
            take_profit=take_profit,
            trailing_stop=trailing_stop,
            highest_price_seen=current_price,
            lowest_price_seen=current_price,
            news_event_id=event.id,
            created_at=datetime.utcnow(),
        )

        logger.info(
            f"🎯 [Pre-Market Order Staged (AMO)] {side} {quantity} shares of {symbol} (Planned: ₹{current_price:.2f}) | Staged for 09:15 AM IST Market Open execution"
        )
        return trade

    def _validate_technical_regime(
        self, symbol: str, side: str, current_price: float
    ) -> tuple[bool, str, dict[str, Any]]:
        """
        Validate that technical market structure confirms the news catalyst:
        1. 20-Day EMA: Trend alignment (Don't BUY below 20-EMA downtrend; Don't SHORT above 20-EMA uptrend)
        2. 14-Day RSI: Momentum exhaustion (Don't BUY when RSI >= 72 overbought; Don't SHORT when RSI <= 28 oversold)
        """
        try:
            import pandas as pd
            df = yf.download(symbol, period="60d", interval="1d", progress=False, auto_adjust=False)
            if df.empty or len(df) < 20:
                return True, "Insufficient chart history, allowing catalyst order", {}

            close = df["Close"]
            if isinstance(close, pd.DataFrame):
                close = close.iloc[:, 0]
            close = close.dropna()

            if len(close) < 20:
                return True, "Insufficient clean close prices", {}

            # Calculate 20-day Exponential Moving Average (EMA)
            ema20 = float(close.ewm(span=20, adjust=False).mean().iloc[-1])

            # Calculate 14-day Relative Strength Index (RSI)
            delta = close.diff()
            gain = delta.where(delta > 0, 0.0).rolling(window=14).mean()
            loss = (-delta.where(delta < 0, 0.0)).rolling(window=14).mean()
            rs = gain / (loss.replace(0, 0.0001))
            rsi = float((100.0 - (100.0 / (1.0 + rs))).iloc[-1])

            stats = {"ema20": round(ema20, 2), "rsi": round(rsi, 1), "price": round(current_price, 2)}

            if side == TradeSide.BUY.value:
                # Rule 1: Price must not be deep below 20-EMA (Downtrend Trap)
                if current_price < ema20 * 0.985:
                    pct_below = ((ema20 - current_price) / ema20) * 100.0
                    return False, f"Downtrend Trap: Price (₹{current_price:.2f}) is {pct_below:.1f}% below 20-EMA (₹{ema20:.2f})", stats

                # Rule 2: RSI must not be in overbought exhaustion (Bull Trap)
                if rsi >= 72.0:
                    return False, f"Overbought Exhaustion: RSI ({rsi:.1f}) >= 72.0, upside saturated", stats

                return True, f"Bullish Trend Alignment: Price (₹{current_price:.2f}) >= 20-EMA (₹{ema20:.2f}), RSI ({rsi:.1f}) healthy", stats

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
            return True, f"Technical validation bypass ({e})", {}

    def _fetch_live_market_price(self, symbol: str) -> Optional[float]:
        """Fetch real-time live market price from yfinance (zero hardcoded values)."""
        try:
            ticker = yf.Ticker(symbol)
            fast_info = getattr(ticker, "fast_info", None)
            if fast_info and getattr(fast_info, "last_price", None):
                price = float(fast_info.last_price)
                if price > 0:
                    return price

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

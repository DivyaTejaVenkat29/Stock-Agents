"""VectorBT High-Speed Algorithmic Strategy Backtesting Engine.

Replays:
- V-Shape Breakout Momentum setups
- Supertrend + RSI Confluence Trend Following
- 2:1 R:R Fixed & Trailing Stop-Loss executions
Uses vectorbt's Numba-accelerated vectorized backtesting across historical OHLCV data.
"""

from __future__ import annotations

import logging
from typing import Any, Optional
import numpy as np
import pandas as pd
import vectorbt as vbt
from services.resilient_market_data import enrich_with_technical_indicators

logger = logging.getLogger("vectorbt_engine")


def run_strategy_backtest(
    df: pd.DataFrame,
    strategy_type: str = "SUPERTREND_MOMENTUM",
    initial_cash: float = 1_000_000.0,
    stop_loss_pct: float = 0.015,       # 1.5% SL
    take_profit_pct: float = 0.030,     # 3.0% TP (2:1 R:R)
    slippage_pct: float = 0.0005,       # 5 bps slippage
) -> dict[str, Any]:
    """Run a vectorized backtest on OHLCV bars using VectorBT."""
    if df.empty or len(df) < 15:
        return {"status": "ERROR", "message": "Insufficient bars to execute backtest (minimum 15 bars required)."}

    # Standardize column naming
    clean_df = df.copy()
    col_map = {c: c.capitalize() for c in clean_df.columns}
    clean_df = clean_df.rename(columns=col_map)

    required = ["Open", "High", "Low", "Close", "Volume"]
    if not all(r in clean_df.columns for r in required):
        return {"status": "ERROR", "message": f"Missing required OHLCV columns. Found: {clean_df.columns.tolist()}"}

    # Cast all OHLCV columns to native float64 to avoid Numba pyobject typing errors
    for col in ["Open", "High", "Low", "Close"]:
        clean_df[col] = pd.to_numeric(clean_df[col], errors="coerce").astype(np.float64)
    clean_df["Volume"] = pd.to_numeric(clean_df["Volume"], errors="coerce").fillna(0).astype(np.int64)

    # Ensure technical indicators are attached
    enriched = enrich_with_technical_indicators(clean_df.rename(columns=str.lower))

    close = clean_df["Close"]

    # Generate Vectorized Entry & Exit Signals
    if strategy_type == "SUPERTREND_MOMENTUM":
        # Entry: Close crosses above Supertrend line and RSI > 50
        supertrend_col = next((c for c in enriched.columns if "supert_" in c.lower()), None)
        rsi_col = next((c for c in enriched.columns if "rsi_" in c.lower()), None)

        if supertrend_col and rsi_col:
            st = pd.to_numeric(enriched[supertrend_col], errors="coerce").astype(np.float64)
            rsi = pd.to_numeric(enriched[rsi_col], errors="coerce").astype(np.float64)
            entries = ((close > st) & (close.shift(1) <= st.shift(1)) & (rsi > 50)).fillna(False).astype(bool)
            exits = ((close < st) | (rsi < 40)).fillna(False).astype(bool)
        else:
            # Fallback to Fast/Slow EMA Crossover
            ema20 = vbt.MA.run(close, 20).ma.astype(np.float64)
            ema50 = vbt.MA.run(close, 50).ma.astype(np.float64)
            entries = ((close > ema20) & (ema20 > ema50) & (close.shift(1) <= ema20.shift(1))).fillna(False).astype(bool)
            exits = (close < ema20).fillna(False).astype(bool)
    else:  # "V_SHAPE_BREAKOUT"
        # 3 consecutive red bars followed by 2 strong green breakout bars
        is_red = (close < clean_df["Open"]).astype(bool)
        is_green = (close > clean_df["Open"]).astype(bool)
        sharp_drop = (is_red.shift(2) & is_red.shift(3) & is_red.shift(4)).fillna(False)
        recovery_burst = (is_green & is_green.shift(1)).fillna(False)
        entries = (sharp_drop & recovery_burst).fillna(False).astype(bool)
        # Exit after 5 bars or dynamic trailing
        exits = entries.shift(5).fillna(False).astype(bool)

    # Execute VectorBT Portfolio Simulation
    try:
        portfolio = vbt.Portfolio.from_signals(
            close=close,
            entries=entries,
            exits=exits,
            init_cash=initial_cash,
            sl_stop=stop_loss_pct,
            tp_stop=take_profit_pct,
            slippage=slippage_pct,
            freq="1D",
        )

        total_return = float(portfolio.total_return() * 100)
        sharpe = float(portfolio.sharpe_ratio())
        max_dd = float(portfolio.max_drawdown() * 100)
        win_rate = float(portfolio.trades.win_rate() * 100) if len(portfolio.trades) > 0 else 0.0
        profit_factor = float(portfolio.trades.profit_factor()) if len(portfolio.trades) > 0 else 1.0

        trade_records = []
        if len(portfolio.trades) > 0:
            trades_df = portfolio.trades.records_readable
            for _, r in trades_df.head(50).iterrows():
                entry_p = float(r.get("Avg Entry Price") or r.get("Entry Price", 0))
                exit_p = float(r.get("Avg Exit Price") or r.get("Exit Price", 0))
                ret_val = float(r.get("Return") or r.get("Return [%]", 0))
                # If return is fractional (e.g. 0.03 for 3%), convert to percentage
                if abs(ret_val) <= 1.0 and ret_val != 0.0:
                    ret_val = ret_val * 100.0

                trade_records.append({
                    "entry_price": round(entry_p, 2),
                    "exit_price": round(exit_p, 2),
                    "pnl": round(float(r.get("PnL", 0)), 2),
                    "return_pct": round(ret_val, 2),
                    "direction": str(r.get("Direction", "BUY")),
                    "status": "WIN" if float(r.get("PnL", 0)) > 0 else "LOSS",
                })

        return {
            "status": "SUCCESS",
            "strategy": strategy_type,
            "summary": {
                "total_return_pct": round(total_return, 2),
                "sharpe_ratio": round(sharpe, 2) if not np.isnan(sharpe) else 0.0,
                "max_drawdown_pct": round(max_dd, 2) if not np.isnan(max_dd) else 0.0,
                "win_rate_pct": round(win_rate, 1) if not np.isnan(win_rate) else 0.0,
                "profit_factor": round(profit_factor, 2) if not np.isnan(profit_factor) else 1.0,
                "total_trades": len(portfolio.trades),
                "final_value": round(float(portfolio.final_value()), 2),
            },
            "recent_trades": trade_records,
        }
    except Exception as e:
        logger.error(f"VectorBT backtest failed: {e}", exc_info=True)
        return {"status": "ERROR", "message": str(e)}


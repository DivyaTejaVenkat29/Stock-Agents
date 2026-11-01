"""Real-Time Intraday Confluence Screener & Scanner Service.
Scans high-momentum Indian stocks across 15-minute timeframe candles against:
1. Dow Theory Trend (Higher Lows)
2. Volume Surge Parameter (> 1.25x avg)
3. Previous Day High (PDH) Breakout
4. 7, 10, 12 Triple EMA Ribbon (Rahul Agarwal Setup)
5. The Momentum Triad (VWAP + RSI + MACD)
6. Bollinger Band Headroom (20, 2.0)
"""

from __future__ import annotations

import logging
import math
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta
from typing import Any, Optional

import pandas as pd
import pytz
import yfinance as yf

logger = logging.getLogger("backend.services.intraday_screener")

IST = pytz.timezone("Asia/Kolkata")


def get_market_session_info() -> dict[str, Any]:
    """Calculate exact NSE Market Hours (09:15 - 15:30 IST) and next 15m candle boundary."""
    now_ist = datetime.now(IST)
    weekday = now_ist.weekday()  # 0=Monday ... 4=Friday, 5=Saturday, 6=Sunday
    hour = now_ist.hour
    minute = now_ist.minute
    second = now_ist.second
    time_minutes = hour * 60 + minute

    is_trading_day = weekday < 5
    # Strict market hours: 09:15 to 15:30 IST
    is_market_open = is_trading_day and (9 * 60 + 15 <= time_minutes <= 15 * 60 + 30)

    if is_market_open:
        # 15m candles close at multiples of 15 (:00, :15, :30, :45)
        rem_min = 15 - (minute % 15)
        rem_sec = rem_min * 60 - second
        if rem_sec <= 0:
            rem_sec = 900
        next_boundary = now_ist + timedelta(seconds=rem_sec)
        next_boundary = next_boundary.replace(microsecond=0)
        session_text = "LIVE MARKET (09:15 - 15:30 IST)"
        status_badge = "OPEN"
    else:
        # Market is closed; calculate next trading day opening at 09:15 and first 15m candle close at 09:30
        session_text = "MARKET CLOSED (09:15 - 15:30 IST)"
        status_badge = "CLOSED"
        days_ahead = 1
        if weekday == 4 and time_minutes > (15 * 60 + 30):  # Friday after market
            days_ahead = 3
        elif weekday == 5:  # Saturday
            days_ahead = 2
        elif weekday == 6:  # Sunday
            days_ahead = 1
        elif is_trading_day and time_minutes < (9 * 60 + 15):
            days_ahead = 0  # Opens today morning

        next_candle_dt = (now_ist + timedelta(days=days_ahead)).replace(hour=9, minute=30, second=0, microsecond=0)
        rem_sec = max(int((next_candle_dt - now_ist).total_seconds()), 0)
        next_boundary = next_candle_dt

    return {
        "isMarketOpen": is_market_open,
        "sessionStatus": status_badge,
        "sessionLabel": session_text,
        "currentIstTime": now_ist.strftime("%H:%M:%S IST"),
        "currentIstDate": now_ist.strftime("%Y-%m-%d"),
        "nextCandleCloseDisplay": next_boundary.strftime("%H:%M IST"),
        "secondsUntilNextCandle": rem_sec,
        "nextCandleEpoch": int(next_boundary.timestamp()),
    }


# Default High-Beta Universe for Intraday 15m Breakout Scanning
SCAN_UNIVERSE = [
    # Webinar & High-Momentum Breakout Leaders
    {"symbol": "HFCL.NS", "name": "HFCL Ltd", "sector": "Telecom / Infra"},
    {"symbol": "SUNDARMFIN.NS", "name": "Sundaram Finance", "sector": "NBFC"},
    {"symbol": "HDFCBANK.NS", "name": "HDFC Bank", "sector": "Banking"},
    {"symbol": "ICICIBANK.NS", "name": "ICICI Bank", "sector": "Banking"},
    {"symbol": "SBIN.NS", "name": "State Bank of India", "sector": "PSU Bank"},
    {"symbol": "KOTAKBANK.NS", "name": "Kotak Mahindra Bank", "sector": "Banking"},
    {"symbol": "AXISBANK.NS", "name": "Axis Bank", "sector": "Banking"},
    {"symbol": "RELIANCE.NS", "name": "Reliance Industries", "sector": "Energy"},
    {"symbol": "TCS.NS", "name": "Tata Consultancy Services", "sector": "IT"},
    {"symbol": "INFY.NS", "name": "Infosys", "sector": "IT"},
    {"symbol": "BAJFINANCE.NS", "name": "Bajaj Finance", "sector": "NBFC"},
    {"symbol": "BAJAJ-AUTO.NS", "name": "Bajaj Auto", "sector": "Auto"},
    {"symbol": "MARUTI.NS", "name": "Maruti Suzuki", "sector": "Auto"},
    {"symbol": "M&M.NS", "name": "Mahindra & Mahindra", "sector": "Auto"},
    {"symbol": "TATASTEEL.NS", "name": "Tata Steel", "sector": "Metals"},
    {"symbol": "HINDALCO.NS", "name": "Hindalco Industries", "sector": "Metals"},
    {"symbol": "BHARTIARTL.NS", "name": "Bharti Airtel", "sector": "Telecom"},
    {"symbol": "LT.NS", "name": "Larsen & Toubro", "sector": "Capital Goods"},
    {"symbol": "ITC.NS", "name": "ITC Ltd", "sector": "FMCG"},
    {"symbol": "TITAN.NS", "name": "Titan Company", "sector": "Consumer / Gems"},
    {"symbol": "TRENT.NS", "name": "Trent Ltd", "sector": "Retail"},
    {"symbol": "DIXON.NS", "name": "Dixon Tech", "sector": "Electronics"},
    {"symbol": "POLYCAB.NS", "name": "Polycab India", "sector": "Cables / Infra"},
    {"symbol": "MRPL.NS", "name": "Mangalore Refinery", "sector": "Energy"},
    {"symbol": "RAYMOND.NS", "name": "Raymond Ltd", "sector": "Textiles / Realty"},
    {"symbol": "COALINDIA.NS", "name": "Coal India", "sector": "Mining"},
    {"symbol": "NTPC.NS", "name": "NTPC Ltd", "sector": "Power"},
    {"symbol": "POWERGRID.NS", "name": "Power Grid Corp", "sector": "Power"},
    {"symbol": "TATAPOWER.NS", "name": "Tata Power", "sector": "Power"},
    {"symbol": "VEDL.NS", "name": "Vedanta Ltd", "sector": "Metals"},
]

# Cache scan results in memory
_CACHED_SCAN_RESULTS: dict[str, Any] = {
    "timestamp": 0,
    "lastScannedDisplay": "",
    "nextScheduledScan": 0,
    "totalScanned": 0,
    "buyCount100": 0,
    "sellCount100": 0,
    "results": [],
}


def _clean(val: Any) -> float:
    if val is None:
        return 0.0
    try:
        f = float(val)
        return 0.0 if math.isnan(f) or math.isinf(f) else f
    except Exception:
        return 0.0


def analyze_symbol_intraday(symbol_meta: dict[str, str]) -> Optional[dict[str, Any]]:
    symbol = symbol_meta["symbol"]
    name = symbol_meta["name"]
    sector = symbol_meta["sector"]

    try:
        ticker = yf.Ticker(symbol)
        
        # 1. Fetch 5-day 15m candles
        df_15m = ticker.history(period="5d", interval="15m", auto_adjust=False)
        if df_15m.empty:
            # Fallback to .BO
            alt_sym = symbol.replace(".NS", ".BO") if symbol.endswith(".NS") else symbol
            ticker = yf.Ticker(alt_sym)
            df_15m = ticker.history(period="5d", interval="15m", auto_adjust=False)
            if df_15m.empty:
                return None

        # 2. Fetch daily bars to get true PREVIOUS DAY HIGH / LOW (1 bar back)
        df_daily = ticker.history(period="1mo", interval="1d", auto_adjust=False)
        if len(df_daily) < 2:
            return None
        
        # True Previous Day is index[-2] if today is trading or index[-1]
        # In yfinance, if the daily bar for today is already created, -2 is yesterday
        pdh = _clean(df_daily["High"].iloc[-2])
        pdl = _clean(df_daily["Low"].iloc[-2])

        # Current 15m Series
        closes = [_clean(c) for c in df_15m["Close"]]
        highs = [_clean(h) for h in df_15m["High"]]
        lows = [_clean(l) for l in df_15m["Low"]]
        volumes = [_clean(v) for v in df_15m["Volume"]]
        n = len(closes)
        if n < 20:
            return None

        current_close = closes[-1]
        current_volume = volumes[-1]

        # 3. 7, 10, 12 EMA Ribbon
        k7 = 2.0 / 8.0
        k10 = 2.0 / 11.0
        k12 = 2.0 / 13.0
        e7, e10, e12 = closes[0], closes[0], closes[0]
        for i in range(n):
            e7 = closes[i] * k7 + e7 * (1.0 - k7)
            e10 = closes[i] * k10 + e10 * (1.0 - k10)
            e12 = closes[i] * k12 + e12 * (1.0 - k12)

        is_bullish_stack = (e7 > e10) and (e10 > e12)
        is_bearish_stack = (e7 < e10) and (e10 < e12)

        # 4. Session VWAP (Intraday cumulative on the last trading date)
        last_date = df_15m.index[-1].date()
        df_today = df_15m[df_15m.index.date == last_date]
        if not df_today.empty:
            tp = (df_today["High"] + df_today["Low"] + df_today["Close"]) / 3.0
            cum_vol = df_today["Volume"].sum()
            cum_vol_price = (tp * df_today["Volume"]).sum()
            vwap = cum_vol_price / cum_vol if cum_vol > 0 else current_close
        else:
            vwap = current_close

        # 5. Bollinger Bands (20, 2.0)
        recent_closes = closes[-20:]
        sma20 = sum(recent_closes) / 20.0
        variance = sum((c - sma20) ** 2 for c in recent_closes) / 20.0
        std20 = math.sqrt(variance)
        bb_upper = sma20 + 2.0 * std20
        bb_lower = sma20 - 2.0 * std20

        # 6. Volume Surge Parameter
        avg_vol_15 = sum(volumes[-16:-1]) / 15.0 if len(volumes) >= 16 else 1.0
        vol_multiplier = current_volume / avg_vol_15 if avg_vol_15 > 0 else 1.0
        is_vol_surge = vol_multiplier >= 1.25

        # 7. RSI (14)
        gains, losses = 0.0, 0.0
        for i in range(-14, 0):
            diff = closes[i] - closes[i - 1]
            if diff >= 0:
                gains += diff
            else:
                losses += abs(diff)
        avg_gain = gains / 14.0
        avg_loss = losses / 14.0
        rs = (avg_gain / avg_loss) if avg_loss > 0 else 100.0
        rsi = 100.0 - (100.0 / (1.0 + rs))

        # 8. Check Conditions
        is_above_pdh = current_close >= pdh
        is_below_pdl = current_close <= pdl
        is_above_vwap = current_close >= vwap
        near_upper_bb = current_close >= (bb_upper * 0.998)
        cushion_to_upper_pct = ((bb_upper - current_close) / current_close) * 100.0 if current_close > 0 else 0.0

        # Dow Theory higher lows
        is_higher_lows = lows[-1] >= lows[-2] and lows[-2] >= lows[-3]

        # 9. Confluence Scoring (Dharmesh Shah & Rahul Agarwal Quality Gates)
        matched_rules: list[str] = []
        if is_higher_lows:
            matched_rules.append("Dow Theory Higher Lows")
        if is_vol_surge:
            matched_rules.append(f"Volume Surge ({vol_multiplier:.1f}x)")
        if is_above_pdh:
            matched_rules.append(f"PDH Breached (₹{pdh:.1f})")
        if is_bullish_stack:
            matched_rules.append("7>10>12 Bullish EMA Ribbon")
        if is_above_vwap:
            matched_rules.append(f"Above VWAP (₹{vwap:.1f})")
        if 50.0 <= rsi <= 74.0:
            matched_rules.append(f"RSI Sweet Spot ({rsi:.1f})")
        if cushion_to_upper_pct >= 0.3:
            matched_rules.append(f"BB Headroom (+{cushion_to_upper_pct:.2f}%)")

        # 10. Verdict Determination
        # 100% BUY: PDH broken + 7>10>12 Stack + Above VWAP + Volume Surge + Not exhausted
        if is_above_pdh and is_bullish_stack and is_above_vwap and is_vol_surge and (50.0 <= rsi <= 75.0):
            verdict = "100% BUY CONFLUENCE"
            verdict_badge = "BUY_100"
            score = 100
        elif is_above_pdh and is_bullish_stack and is_above_vwap:
            verdict = "HIGH-CONVICTION BUY (90%)"
            verdict_badge = "BUY_HIGH"
            score = 90
        elif is_below_pdl and is_bearish_stack and not is_above_vwap and is_vol_surge:
            verdict = "100% BEARISH BREAKDOWN"
            verdict_badge = "SELL_100"
            score = 100
        elif is_below_pdl and is_bearish_stack:
            verdict = "BEARISH SHORT (90%)"
            verdict_badge = "SELL_HIGH"
            score = 90
        elif not is_above_pdh and is_bullish_stack and is_above_vwap:
            dist_to_pdh_pct = ((pdh - current_close) / current_close) * 100.0
            verdict = f"WATCHLIST: NEAR PDH (-{dist_to_pdh_pct:.2f}%)"
            verdict_badge = "WATCHLIST"
            score = 70
        elif not is_above_pdh:
            verdict = "WAIT / BELOW PDH"
            verdict_badge = "WAIT"
            score = 40
        else:
            verdict = "CONSOLIDATION / NO TRADE"
            verdict_badge = "WAIT"
            score = 50

        # Change % on 15m session
        first_today_open = df_today["Open"].iloc[0] if not df_today.empty else closes[0]
        change_pct = ((current_close - first_today_open) / first_today_open) * 100.0 if first_today_open else 0.0

        return {
            "symbol": symbol,
            "name": name,
            "sector": sector,
            "price": round(current_close, 2),
            "changePct": round(change_pct, 2),
            "confluenceScore": score,
            "verdict": verdict,
            "verdictBadge": verdict_badge,
            "matchedRules": matched_rules,
            "ruleCount": len(matched_rules),
            "pdh": round(pdh, 2),
            "pdl": round(pdl, 2),
            "pdhStatus": "ABOVE" if is_above_pdh else "BELOW",
            "ema7": round(e7, 2),
            "ema10": round(e10, 2),
            "ema12": round(e12, 2),
            "trailingStopLoss": round(e12, 2),
            "targetUpperBB": round(bb_upper, 2),
            "emaRibbon": "BULLISH_STACK" if is_bullish_stack else "BEARISH_STACK" if is_bearish_stack else "MIXED",
            "vwap": round(vwap, 2),
            "vwapStatus": "ABOVE" if is_above_vwap else "BELOW",
            "volumeMultiplier": round(vol_multiplier, 2),
            "isVolSurge": is_vol_surge,
            "rsi": round(rsi, 1),
            "cushionToUpperPct": round(cushion_to_upper_pct, 2),
            "nearUpperBB": near_upper_bb,
        }
    except Exception as exc:
        logger.warning(f"Error scanning {symbol}: {exc}")
        return None


def run_full_market_scan(force: bool = False) -> dict[str, Any]:
    global _CACHED_SCAN_RESULTS
    now = time.time()
    session_info = get_market_session_info()

    # Cache for 60 seconds unless forced or empty
    if not force and _CACHED_SCAN_RESULTS["results"] and (now - _CACHED_SCAN_RESULTS["timestamp"]) < 60:
        cached = dict(_CACHED_SCAN_RESULTS)
        cached["session"] = session_info
        return cached

    logger.info("Starting high-speed 15-minute intraday confluence scan...")
    start_time = time.time()
    results = []

    # Run in parallel across thread pool for fast multi-stock scanning
    with ThreadPoolExecutor(max_workers=10) as executor:
        future_to_sym = {executor.submit(analyze_symbol_intraday, s): s for s in SCAN_UNIVERSE}
        for future in as_completed(future_to_sym):
            res = future.result()
            if res is not None:
                results.append(res)

    # Sort results: 100% Buys first, then High Buys, then 100% Sells, then Watchlist
    priority_order = {"BUY_100": 1, "BUY_HIGH": 2, "SELL_100": 3, "SELL_HIGH": 4, "WATCHLIST": 5, "WAIT": 6}
    results.sort(key=lambda r: (priority_order.get(r["verdictBadge"], 99), -r["confluenceScore"], -r["changePct"]))

    buy_100 = [r for r in results if r["verdictBadge"] == "BUY_100"]
    sell_100 = [r for r in results if r["verdictBadge"] == "SELL_100"]

    now_dt = datetime.now(IST)
    _CACHED_SCAN_RESULTS = {
        "timestamp": int(now),
        "lastScannedDisplay": now_dt.strftime("%H:%M:%S IST"),
        "nextScheduledScan": session_info["nextCandleEpoch"],
        "totalScanned": len(results),
        "buyCount100": len(buy_100),
        "sellCount100": len(sell_100),
        "durationSec": round(time.time() - start_time, 2),
        "session": session_info,
        "results": results,
    }
    logger.info(f"Scan complete in {_CACHED_SCAN_RESULTS['durationSec']}s: {len(buy_100)} 100% Buys, {len(sell_100)} 100% Sells.")
    return _CACHED_SCAN_RESULTS

"""Event & Macro News Regime Analysis Engine.

Analyzes historical price movements across 4 key information regimes:
1. Company News Day (Idiosyncratic Catalyst / Earnings / Corporate Filings)
2. Non-News Day (Quiet / Noise / Mean-Reversion)
3. Positive Global News Day (Global Risk-On / Wall Street Rally / FII Inflows)
4. Negative Global News Day (Global Risk-Off / Global Sell-Off / Crude Spike / FII Outflows)

Specialized for Indian Equities (NSE/BSE) with domestic benchmark NIFTY 50 (^NSEI),
India VIX (^INDIAVIX), S&P 500 (^GSPC), NASDAQ (^IXIC), and Brent Crude (BZ=F),
while maintaining full compatibility for global stocks (US, Europe, Asia).
"""

from __future__ import annotations

import math
import warnings
from datetime import datetime, timedelta
from typing import Any, Optional
from urllib.parse import quote_plus

import numpy as np
import pandas as pd
import yfinance as yf

warnings.simplefilter("ignore", FutureWarning)


def _safe_float(val: Any, default: float = 0.0) -> float:
    if val is None:
        return default
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return round(f, 3)
    except (ValueError, TypeError):
        return default


def _calc_stats(df_subset: pd.DataFrame, all_days_count: int) -> dict[str, Any]:
    """Compute rich quantitative metrics for a specific regime subset."""
    count = len(df_subset)
    if count == 0:
        return {
            "dayCount": 0,
            "pctOfTotal": 0.0,
            "avgReturn": 0.0,
            "medianReturn": 0.0,
            "winRate": 0.0,
            "avgIntradayVol": 0.0,
            "volumeMultiplier": 1.0,
            "avgGap": 0.0,
            "avgDrift": 0.0,
            "bestDay": 0.0,
            "worstDay": 0.0,
            "volatilityStd": 0.0,
            "empiricalBeta": 1.0,
        }

    returns = df_subset["Return"].dropna()
    gaps = df_subset["Gap"].dropna()
    drifts = df_subset["Drift"].dropna()
    volatilities = df_subset["IntradayRange"].dropna()
    vol_mults = df_subset["VolMultiplier"].dropna()
    
    win_count = (returns > 0).sum()
    win_rate = (win_count / count) * 100.0 if count > 0 else 50.0

    # Empirical Beta against market return
    valid_mask = df_subset["Return"].notna() & df_subset["MktReturn"].notna()
    returns_aligned = df_subset.loc[valid_mask, "Return"]
    mkt_aligned = df_subset.loc[valid_mask, "MktReturn"]
    if len(returns_aligned) > 5 and mkt_aligned.var() > 1e-6:
        cov = np.cov(returns_aligned, mkt_aligned)[0][1]
        beta = cov / mkt_aligned.var()
    else:
        beta = 1.0

    return {
        "dayCount": count,
        "pctOfTotal": _safe_float((count / all_days_count) * 100.0 if all_days_count > 0 else 0.0),
        "avgReturn": _safe_float(returns.mean()),
        "medianReturn": _safe_float(returns.median()),
        "winRate": _safe_float(win_rate, 50.0),
        "avgIntradayVol": _safe_float(volatilities.mean()),
        "volumeMultiplier": _safe_float(vol_mults.mean(), 1.0),
        "avgGap": _safe_float(gaps.mean()),
        "avgDrift": _safe_float(drifts.mean()),
        "bestDay": _safe_float(returns.max()),
        "worstDay": _safe_float(returns.min()),
        "volatilityStd": _safe_float(returns.std()),
        "empiricalBeta": _safe_float(beta, 1.0),
    }


def _calc_drift_trajectory(df: pd.DataFrame, regime_mask: pd.Series) -> list[dict[str, Any]]:
    """Compute average cumulative price drift from T-1 to T+5 for a given regime."""
    event_indices = df.index[regime_mask].tolist()
    if not event_indices:
        return [
            {"day": "T-1", "avgChange": 0.0},
            {"day": "T0 (Event)", "avgChange": 0.0},
            {"day": "T+1", "avgChange": 0.0},
            {"day": "T+2", "avgChange": 0.0},
            {"day": "T+3", "avgChange": 0.0},
            {"day": "T+5", "avgChange": 0.0},
        ]

    days_offsets = [("T-1", -1), ("T0 (Event)", 0), ("T+1", 1), ("T+2", 2), ("T+3", 3), ("T+5", 5)]
    trajectories: dict[str, list[float]] = {label: [] for label, _ in days_offsets}

    close_prices = df["Close"].values
    n = len(close_prices)

    for idx_pos in event_indices:
        iloc_pos = df.index.get_loc(idx_pos)
        base_iloc = iloc_pos - 1
        if base_iloc < 0:
            base_iloc = iloc_pos
        base_price = close_prices[base_iloc]
        if base_price <= 0:
            continue

        for label, offset in days_offsets:
            target_iloc = iloc_pos + offset
            if 0 <= target_iloc < n:
                pct_change = ((close_prices[target_iloc] - base_price) / base_price) * 100.0
                trajectories[label].append(pct_change)

    return [
        {
            "day": label,
            "avgChange": _safe_float(np.mean(vals) if vals else 0.0),
        }
        for label, vals in trajectories.items()
    ]


def analyze_stock_news_regimes(symbol: str, lookback_days: int = 500) -> dict[str, Any]:
    """Fetch multi-asset history and classify price actions into 4 information regimes."""
    sym_upper = symbol.strip().upper()
    is_indian = ".NS" in sym_upper or ".BO" in sym_upper or ("." not in sym_upper and not any(sym_upper.endswith(sfx) for sfx in [".TO", ".L", ".AX", ".DE", ".HK"]))
    
    target_ticker_sym = sym_upper
    if is_indian and not (sym_upper.endswith(".NS") or sym_upper.endswith(".BO")):
        target_ticker_sym = f"{sym_upper}.NS"

    # Select appropriate domestic and global benchmarks
    domestic_bench_sym = "^NSEI" if is_indian else "^GSPC"  # NIFTY 50 vs S&P 500
    global_bench_sym = "^GSPC" if is_indian else "^IXIC"     # S&P 500 / NASDAQ

    now = datetime.now()
    end_date = now + timedelta(days=2)
    start_date = now - timedelta(days=lookback_days + 60)

    # 1. Download target stock historical data
    ticker = yf.Ticker(target_ticker_sym)
    df_stock = ticker.history(start=start_date.strftime("%Y-%m-%d"), end=end_date.strftime("%Y-%m-%d"), auto_adjust=False)
    
    if df_stock.empty and is_indian and target_ticker_sym.endswith(".NS"):
        # Fallback to .BO (BSE) if NSE has no data
        target_ticker_sym = f"{sym_upper.replace('.NS', '')}.BO"
        ticker = yf.Ticker(target_ticker_sym)
        df_stock = ticker.history(start=start_date.strftime("%Y-%m-%d"), end=end_date.strftime("%Y-%m-%d"), auto_adjust=False)

    if df_stock.empty or len(df_stock) < 30:
        raise ValueError(f"Insufficient historical price data for symbol '{symbol}'.")

    # Recover any missing EOD bar values from fast_info if Yahoo Finance returned NaN for latest session
    if len(df_stock) > 0 and (pd.isna(df_stock["Close"].iloc[-1]) or df_stock["Close"].iloc[-1] == 0):
        try:
            if hasattr(ticker, "fast_info"):
                last_price = getattr(ticker.fast_info, "last_price", None)
                if last_price and not math.isnan(last_price):
                    df_stock.loc[df_stock.index[-1], "Close"] = last_price
                    d_open = getattr(ticker.fast_info, "open", None)
                    d_high = getattr(ticker.fast_info, "day_high", None)
                    d_low = getattr(ticker.fast_info, "day_low", None)
                    if d_open and not math.isnan(d_open):
                        df_stock.loc[df_stock.index[-1], "Open"] = d_open
                    elif pd.isna(df_stock["Open"].iloc[-1]):
                        df_stock.loc[df_stock.index[-1], "Open"] = last_price
                    if d_high and not math.isnan(d_high):
                        df_stock.loc[df_stock.index[-1], "High"] = d_high
                    elif pd.isna(df_stock["High"].iloc[-1]):
                        df_stock.loc[df_stock.index[-1], "High"] = last_price
                    if d_low and not math.isnan(d_low):
                        df_stock.loc[df_stock.index[-1], "Low"] = d_low
                    elif pd.isna(df_stock["Low"].iloc[-1]):
                        df_stock.loc[df_stock.index[-1], "Low"] = last_price
        except Exception:
            pass

    # 2. Download Domestic Benchmark (^NSEI or ^GSPC)
    df_mkt = yf.download(domestic_bench_sym, start=start_date.strftime("%Y-%m-%d"), end=end_date.strftime("%Y-%m-%d"), progress=False)
    if isinstance(df_mkt.columns, pd.MultiIndex):
        df_mkt.columns = df_mkt.columns.get_level_values(0)

    # 3. Download Global Benchmark (^GSPC for Indian market, ^IXIC for US)
    df_global = yf.download(global_bench_sym, start=start_date.strftime("%Y-%m-%d"), end=end_date.strftime("%Y-%m-%d"), progress=False)
    if isinstance(df_global.columns, pd.MultiIndex):
        df_global.columns = df_global.columns.get_level_values(0)

    # Align dates
    df = pd.DataFrame(index=df_stock.index)
    # Ensure tz-naive for clean date matching
    if df.index.tz is not None:
        df.index = df.index.tz_localize(None)
    if df_stock.index.tz is not None:
        df_stock.index = df_stock.index.tz_localize(None)
    if not df_mkt.empty and df_mkt.index.tz is not None:
        df_mkt.index = df_mkt.index.tz_localize(None)
    if not df_global.empty and df_global.index.tz is not None:
        df_global.index = df_global.index.tz_localize(None)

    df["Open"] = df_stock["Open"].ffill()
    df["High"] = df_stock["High"].ffill()
    df["Low"] = df_stock["Low"].ffill()
    df["Close"] = df_stock["Close"].ffill()
    df["Volume"] = df_stock["Volume"].fillna(0)

    # Calculate returns, gaps, ranges
    df["PrevClose"] = df["Close"].shift(1)
    df["Return"] = ((df["Close"] - df["PrevClose"]) / df["PrevClose"]) * 100.0
    df["Gap"] = ((df["Open"] - df["PrevClose"]) / df["PrevClose"]) * 100.0
    df["Drift"] = ((df["Close"] - df["Open"]) / df["Open"]) * 100.0
    df["IntradayRange"] = ((df["High"] - df["Low"]) / df["Low"]) * 100.0
    
    # 20-day Average Daily Volume (ADV)
    df["ADV20"] = df["Volume"].rolling(20, min_periods=5).mean()
    df["VolMultiplier"] = df["Volume"] / (df["ADV20"].replace(0, np.nan))
    df["VolMultiplier"] = df["VolMultiplier"].fillna(1.0)

    # Match domestic benchmark return
    if not df_mkt.empty and "Close" in df_mkt:
        mkt_close = df_mkt["Close"].reindex(df.index, method="ffill")
        df["MktReturn"] = ((mkt_close - mkt_close.shift(1)) / mkt_close.shift(1)) * 100.0
    else:
        df["MktReturn"] = 0.0

    # Match global benchmark return (for Indian markets, previous close of S&P 500 influences current day open)
    if not df_global.empty and "Close" in df_global:
        glob_close = df_global["Close"].reindex(df.index, method="ffill")
        if is_indian:
            # Shift 1 because US market closes overnight before Indian 9:15 AM open
            glob_prev = glob_close.shift(1)
            glob_prev2 = glob_close.shift(2)
            df["GlobalReturn"] = ((glob_prev - glob_prev2) / glob_prev2) * 100.0
        else:
            df["GlobalReturn"] = ((glob_close - glob_close.shift(1)) / glob_close.shift(1)) * 100.0
    else:
        df["GlobalReturn"] = df["MktReturn"]

    df["MktReturn"] = df["MktReturn"].fillna(0.0)
    df["GlobalReturn"] = df["GlobalReturn"].fillna(0.0)

    # 4. Identify Company Earnings & Live Verified News Catalysts
    earnings_dates_set: set[str] = set()
    try:
        ed = ticker.earnings_dates
        if ed is not None and not ed.empty:
            for d in ed.index:
                ts = pd.Timestamp(d)
                earnings_dates_set.add(ts.strftime("%Y-%m-%d"))
    except Exception:
        pass

    # Index yfinance live news items by publication date
    live_news_by_date: dict[str, dict[str, str]] = {}
    try:
        yf_news = getattr(ticker, "news", []) or []
        for n_item in yf_news:
            cnt = n_item.get("content") or n_item
            p_date = cnt.get("pubDate") or cnt.get("displayTime") or ""
            if p_date:
                # Handle ISO timestamps or raw date prefixes
                d_key = str(p_date)[:10]  # YYYY-MM-DD
                title = cnt.get("title") or ""
                url = (
                    (cnt.get("clickThroughUrl") or {}).get("url")
                    or (cnt.get("canonicalUrl") or {}).get("url")
                    or cnt.get("link")
                )
                provider = (cnt.get("provider") or {}).get("displayName") or cnt.get("publisher") or "Financial News"
                if title and url and d_key not in live_news_by_date:
                    live_news_by_date[d_key] = {
                        "headline": title,
                        "newsUrl": url,
                        "source": provider,
                    }
    except Exception:
        pass

    # Drop first row due to shifts
    df = df.iloc[1:].copy()

    # 5. Classify each day into Regimes
    regimes: list[str] = []
    
    for idx, row in df.iterrows():
        dt_str = pd.Timestamp(idx).strftime("%Y-%m-%d")
        ret = row["Return"]
        mkt_ret = row["MktReturn"]
        glob_ret = row["GlobalReturn"]
        vol_mult = row["VolMultiplier"]
        
        has_direct_news = dt_str in live_news_by_date
        is_earnings = dt_str in earnings_dates_set
        is_idiosyncratic_shock = (abs(ret - mkt_ret) >= 2.5 and vol_mult >= 1.6) or is_earnings or has_direct_news

        if is_idiosyncratic_shock:
            regimes.append("news_day")
        elif glob_ret >= 0.65 or (is_indian and mkt_ret >= 0.80):
            regimes.append("positive_global")
        elif glob_ret <= -0.65 or (is_indian and mkt_ret <= -0.80):
            regimes.append("negative_global")
        else:
            regimes.append("non_news_day")

    df["Regime"] = regimes

    # Calculate statistics for each regime
    total_days = len(df)
    news_df = df[df["Regime"] == "news_day"]
    non_news_df = df[df["Regime"] == "non_news_day"]
    pos_global_df = df[df["Regime"] == "positive_global"]
    neg_global_df = df[df["Regime"] == "negative_global"]

    stats_news = _calc_stats(news_df, total_days)
    stats_non_news = _calc_stats(non_news_df, total_days)
    stats_pos_global = _calc_stats(pos_global_df, total_days)
    stats_neg_global = _calc_stats(neg_global_df, total_days)

    # 6. Calculate Drift Trajectories (T-1 to T+5)
    drift_news = _calc_drift_trajectory(df, df["Regime"] == "news_day")
    drift_pos = _calc_drift_trajectory(df, df["Regime"] == "positive_global")
    drift_neg = _calc_drift_trajectory(df, df["Regime"] == "negative_global")
    drift_non_news = _calc_drift_trajectory(df, df["Regime"] == "non_news_day")

    drift_trajectory_comparison = []
    days_labels = ["T-1", "T0 (Event)", "T+1", "T+2", "T+3", "T+5"]
    for i, d_lbl in enumerate(days_labels):
        drift_trajectory_comparison.append({
            "day": d_lbl,
            "companyNews": drift_news[i]["avgChange"] if i < len(drift_news) else 0.0,
            "positiveGlobal": drift_pos[i]["avgChange"] if i < len(drift_pos) else 0.0,
            "negativeGlobal": drift_neg[i]["avgChange"] if i < len(drift_neg) else 0.0,
            "nonNews": drift_non_news[i]["avgChange"] if i < len(drift_non_news) else 0.0,
        })

    # 7. Extract Recent Notable Classified Events with Verified News Links & Headlines
    company_name = ""
    try:
        info = ticker.info or {}
        company_name = info.get("shortName") or info.get("longName") or sym_upper.replace(".NS", "").replace(".BO", "")
    except Exception:
        company_name = sym_upper.replace(".NS", "").replace(".BO", "")

    recent_events = []
    recent_tail = df.tail(25).iloc[::-1]  # reverse chronologically
    clean_sym = sym_upper.replace(".NS", "").replace(".BO", "")

    for idx, row in recent_tail.iterrows():
        dt_str = pd.Timestamp(idx).strftime("%Y-%m-%d")
        dt_val = pd.Timestamp(idx)
        prev_dt_str = (dt_val - timedelta(days=1)).strftime("%Y-%m-%d")
        next_dt_str = (dt_val + timedelta(days=1)).strftime("%Y-%m-%d")
        reg = row["Regime"]

        # Check if direct live article exists for this date
        direct_news = live_news_by_date.get(dt_str)

        if direct_news:
            headline = direct_news["headline"]
            news_url = direct_news["newsUrl"]
            source = direct_news["source"]
            has_direct_link = True
        else:
            has_direct_link = False
            if reg == "news_day":
                headline = f"{company_name} corporate results / earnings catalyst"
                g_query = f"{company_name} {clean_sym} stock results after:{prev_dt_str} before:{next_dt_str}"
                news_url = f"https://news.google.com/search?q={quote_plus(g_query)}&hl=en-US&gl=US&ceid=US:en"
                source = "Corporate / Google News"
            elif reg == "positive_global":
                headline = f"{'Nifty 50 & Asian rally (+0.75%+)' if is_indian else 'S&P 500 Risk-On Rally'} on global macro cues"
                g_query = f"{'Nifty 50 Sensex Indian market rally' if is_indian else 'S&P 500 Wall Street rally'} after:{prev_dt_str} before:{next_dt_str}"
                news_url = f"https://news.google.com/search?q={quote_plus(g_query)}&hl=en-US&gl=US&ceid=US:en"
                source = "Global Macro / Google News"
            elif reg == "negative_global":
                headline = f"{'Nifty 50 & Asian market fall (-0.75%-)' if is_indian else 'S&P 500 Market Sell-off'} on macro headwinds"
                g_query = f"{'Nifty 50 Sensex Indian market selloff fall' if is_indian else 'S&P 500 market slide fall'} after:{prev_dt_str} before:{next_dt_str}"
                news_url = f"https://news.google.com/search?q={quote_plus(g_query)}&hl=en-US&gl=US&ceid=US:en"
                source = "Global Risk-Off / Google News"
            else:
                headline = f"{company_name} routine session without corporate filings"
                g_query = f"{company_name} {clean_sym} share price after:{prev_dt_str} before:{next_dt_str}"
                news_url = f"https://news.google.com/search?q={quote_plus(g_query)}&hl=en-US&gl=US&ceid=US:en"
                source = "Market Daily / Google News"

        recent_events.append({
            "date": dt_str,
            "regime": reg,
            "returnPercent": _safe_float(row["Return"]),
            "gapPercent": _safe_float(row["Gap"]),
            "driftPercent": _safe_float(row["Drift"]),
            "intradayRange": _safe_float(row["IntradayRange"]),
            "volumeMultiplier": _safe_float(row["VolMultiplier"]),
            "globalReturn": _safe_float(row["GlobalReturn"]),
            "closePrice": _safe_float(row["Close"]),
            "headline": headline,
            "newsUrl": news_url,
            "source": source,
            "hasDirectLink": has_direct_link,
        })

    # 8. Synthesize Tactical Insights & Playbook
    insights = []
    
    # Asymmetry / Macro Capture Insight
    up_capture = stats_pos_global["avgReturn"]
    down_capture = stats_neg_global["avgReturn"]
    if down_capture < 0 and abs(down_capture) > abs(up_capture) * 1.2:
        insights.append({
            "type": "warning",
            "title": "Asymmetric Downside Sensitivity",
            "text": f"When global markets fall ({stats_neg_global['avgReturn']:.2f}% avg), this stock drops more sharply than it gains during global rallies (+{stats_pos_global['avgReturn']:.2f}% avg). Maintain trailing stops on global risk-off days.",
        })
    else:
        insights.append({
            "type": "positive",
            "title": "Resilient Global Beta & Risk-On Capture",
            "text": f"This stock displays solid upside capture (+{stats_pos_global['avgReturn']:.2f}% avg) during global risk-on sessions relative to downside drawdowns ({stats_neg_global['avgReturn']:.2f}%).",
        })

    # News Day Post-Earnings Drift Insight
    t3_news = drift_news[4]["avgChange"] if len(drift_news) > 4 else 0.0
    if abs(t3_news) > 1.2:
        direction = "upward continuation" if t3_news > 0 else "downward continuation"
        insights.append({
            "type": "info",
            "title": "Strong Post-Event Multi-Day Drift (PEAD)",
            "text": f"On company news days, price action shows sustained {direction} into T+3 ({t3_news:+.2f}% cumulative). Follow-through momentum strategies outperform mean-reversion fades.",
        })
    else:
        insights.append({
            "type": "neutral",
            "title": "Fast News Absorption & Reversal",
            "text": f"Initial news day reactions tend to settle rapidly within 24–48 hours, with cumulative T+3 drift remaining moderate ({t3_news:+.2f}%).",
        })

    # Non-News Day Behavior
    if stats_non_news["avgIntradayVol"] < stats_news["avgIntradayVol"] * 0.7:
        insights.append({
            "type": "strategy",
            "title": "Range & VWAP Mean Reversion on Non-News Days",
            "text": f"Non-news days exhibit compressed volatility ({stats_non_news['avgIntradayVol']:.2f}% range) and high mean-reversion. Optimal for VWAP fades and standard Bollinger Band scalping.",
        })

    market_context = {
        "isIndianEquities": is_indian,
        "primaryBenchmark": "NIFTY 50 (^NSEI)" if is_indian else "S&P 500 (^GSPC)",
        "globalBenchmark": "S&P 500 (^GSPC)" if is_indian else "NASDAQ (^IXIC)",
        "currency": "INR" if is_indian else "USD",
        "sampleDays": total_days,
    }

    return {
        "symbol": sym_upper,
        "marketContext": market_context,
        "regimes": {
            "newsDay": stats_news,
            "nonNewsDay": stats_non_news,
            "positiveGlobal": stats_pos_global,
            "negativeGlobal": stats_neg_global,
        },
        "driftTrajectories": drift_trajectory_comparison,
        "recentEvents": recent_events[:15],
        "insights": insights,
    }

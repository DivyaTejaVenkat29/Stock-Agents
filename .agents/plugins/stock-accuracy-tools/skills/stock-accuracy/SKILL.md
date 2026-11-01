---
name: stock-accuracy
description: >-
  Use to audit stock financial accuracy, verify live exchange quote sanity,
  compute Stanford 9-factor Piotroski F-scores, Altman Z-scores, and calculate
  institutional Monte Carlo Value at Risk (VaR) via the Stock Accuracy MCP Server.
---

# Stock Accuracy & Financial Intelligence Skill

This skill guides high-accuracy verification of equity fundamentals and market data.

## Available MCP Tools

When the `stock-accuracy-tools` MCP server is active, you have access to:

1. **`verify_stock_quote(symbol)`**:
   - Queries real-time price extremes (LTP, Day High, Day Low, Open, Prev Close).
   - Validates that high >= low, spread is positive, and data matches exchange ticks.
   - Outputs confidence score (up to 99.5%).

2. **`audit_piotroski_f_score(symbol)`**:
   - Computes Stanford 9-factor Piotroski F-score ($0$ to $9$) and breakdown.
   - Evaluates profitability, operating cash flow vs PAT, leverage, liquidity, and asset turnover.
   - Computes NYU Stern Altman Emerging Market $Z'$-score for bankruptcy risk classification (`SAFE`, `GREY`, `DISTRESS`).

3. **`compute_portfolio_stress_var(holdings_json, nifty_shock_pct, crude_shock_pct)`**:
   - Computes Value at Risk (VaR at 95% and 99%) and weighted portfolio beta.
   - Simulates macro shocks across sectors.

4. **`get_sector_standardized_zscores(sector_name)`**:
   - Computes Scikit-Learn `StandardScaler` Z-scores ($Z = \frac{P - \mu}{\sigma}$) for all constituents.
   - Identifies statistical outliers (`EXTREME_OVERBOUGHT`, `EXTREME_OVERSOLD`, `NEUTRAL`).

## When to Activate
- Prior to advising on buy/hold/trim portfolio decisions.
- When cross-checking corporate earnings reports and operating margin changes.
- To detect earnings manipulation or distressed balance sheets.

# 🤖 Autonomous Multi-Agent Stock Market Paper-Trading System

An autonomous, multi-agent algorithmic paper-trading pipeline built for the Indian Stock Market (NSE/BSE). The system ingests morning financial news, performs stock-specific sentiment scoring, sizes virtual positions (2:1 R:R), tracks real-time market ticks, and compiles post-market evaluations with continuous fine-tuning feedback datasets.

---

## 🏗️ System Architecture & 4 Autonomous Agents

```
                    ┌────────────────────────────────────────────────────────┐
                    │      PRE-MARKET (08:30 AM IST) - AGENT 1               │
                    │  ICICI Direct / CNBC-TV18 / NDTV Profit / RSS Feeds    │
                    │  Entity Extraction & Sentiment Scoring (-1.0 to +1.0)  │
                    └──────────────────────────┬─────────────────────────────┘
                                               │
                                               ▼
                    ┌────────────────────────────────────────────────────────┐
                    │      PRE-MARKET (09:00 AM IST) - AGENT 2               │
                    │  Virtual Order Execution & Position Sizing (5% max)    │
                    │  Risk Calibration (0.75x ATR SL, 1.35x ATR TP)         │
                    │  SQLite / MySQL Logging                                │
                    └──────────────────────────┬─────────────────────────────┘
                                               │
                                               ▼
                    ┌────────────────────────────────────────────────────────┐
                    │      MARKET HOURS (09:15 AM - 03:30 PM IST) - AGENT 3  │
                    │  Live Tick Polling / Streaming via yfinance            │
                    │  Entry Fills, Trailing Stop-Loss, Target/SL Exits      │
                    │  Mandatory 03:15 PM IST Intraday Square-Off            │
                    └──────────────────────────┬─────────────────────────────┘
                                               │
                                               ▼
                    ┌────────────────────────────────────────────────────────┐
                    │      POST-MARKET (04:00 PM IST) - AGENT 4              │
                    │  Realized P&L, Win Rate %, Profit Factor, Max DD       │
                    │  Daily Executive Markdown Report Generation            │
                    │  Continuous Fine-Tuning Dataset Compiler (JSONL)       │
                    └────────────────────────────────────────────────────────┘
```

---

## 📁 Directory Layout

```
d:/Stock-forecast/trading_agents/
├── .env                          # MySQL credentials & LLM API keys
├── .env.example                  # Template configuration
├── config.py                     # Risk management, capital, and MySQL connection settings
├── database/
│   ├── connection.py             # MySQL connection pooling & auto DB creation (PyMySQL)
│   └── models.py                 # NewsEvent, Trade, TickLog, AgentEvaluation, FeedbackDataset
├── scrapers/
│   ├── news_scraper.py           # Multi-source scraper (ICICI Direct, CNBC-TV18, NDTV Profit, RSS)
│   └── ticker_mapper.py          # Entity recognition & Indian Stock directory mapping (Company -> .NS)
├── agents/
│   ├── agent1_news_sentiment.py  # Agent 1: Pre-Market News Ingestion & Sentiment Scoring
│   ├── agent2_order_execution.py # Agent 2: Virtual Order Placement & 2:1 R:R Risk Logger
│   ├── agent3_market_monitor.py  # Agent 3: Real-Time Market Tick & Exit Monitoring
│   └── agent4_post_market.py     # Agent 4: Post-Market P&L & LLM Fine-Tuning Dataset Compiler
├── pipeline.py                   # Central orchestrator & full-day simulation engine
├── scheduler.py                  # APScheduler IST cron daemon (08:30, 09:00, 09:15-15:30, 16:00)
├── run_pipeline.py               # CLI tool with --mode flags & report inspector
├── sample_data.py                # Curated pre-market news feeds for testing
├── feedback_dataset.jsonl        # Compiled (Prompt, Reasoning, Outcome, Reward) training dataset
└── reports/                      # Daily post-market performance executive reports
```

---

## 🗄️ Database Schema

### 1. `news_events`
- `id`: Integer Primary Key
- `source`: ICICI Direct / CNBC-TV18 / NDTV Profit
- `headline`: Raw financial headline
- `symbol`: NSE Ticker (e.g., `RELIANCE.NS`)
- `company_name`: Indian company entity name
- `sentiment_score`: Normalized float from `-1.0` (Bearish) to `+1.0` (Bullish)
- `conviction`: `HIGH_POSITIVE`, `MODERATE_POSITIVE`, `NEUTRAL`, `HIGH_NEGATIVE`
- `confidence_pct`: Model confidence percentage (0–100%)
- `reasoning`: Fundamental rationale for catalyst
- `trade_action`: `BUY`, `SHORT`, or `AVOID`

### 2. `trades`
- `id`: Integer Primary Key
- `trade_ref`: Unique trade reference ID (e.g. `TRD-20260818-B5A1498C`)
- `symbol`: Stock ticker
- `side`: `BUY` or `SHORT`
- `status`: `PENDING` $\rightarrow$ `FILLED` $\rightarrow$ `TARGET_HIT` / `STOP_LOSS_HIT` / `TRAILING_STOP_HIT` / `SQUARE_OFF`
- `quantity`: Number of shares sized to 5% virtual capital
- `planned_entry` / `executed_entry`: Order price targets
- `stop_loss`: Volatility-scaled Stop Loss (0.75x 14-day ATR, typically 0.75% to 1.25%)
- `take_profit`: Realistic Intraday Take Profit Target (1.35x 14-day ATR, typically 1.30% to 1.95%)
- `trailing_stop`: Dynamic trailing stop activated at +0.75% unrealized gain with breakeven shield
- `realized_pnl` / `realized_pnl_pct`: Realized P&L in ₹ and %

### 3. `agent_evaluations`
- `evaluation_date`: `YYYY-MM-DD`
- `total_trades`, `winning_trades`, `losing_trades`, `win_rate_pct`
- `total_pnl`, `gross_profit`, `gross_loss`, `profit_factor`, `max_drawdown_pct`
- `sentiment_accuracy_pct`: Directional predictive accuracy of news sentiment
- `report_markdown`: Full daily executive report

### 4. `feedback_dataset`
- Exported to `feedback_dataset.jsonl` with paired input prompts, LLM sentiment completions, actual market P&L outcomes, and scalar rewards (`+1.0` for win, `-1.0` for false positive/loss) for Direct Preference Optimization (DPO) and fine-tuning.

---

## 🚀 Setup & Execution Guide

### 1. Configure Environment (Optional)
Create `.env` or set environment variables:
```bash
OPENAI_API_KEY=your_openai_api_key   # Optional (Uses built-in Quant NLP engine if omitted)
LLM_MODEL=gpt-4o-mini
```

### 2. Run Full-Day Simulation (End-to-End)
Runs the entire 4-agent cycle with realistic market ticks, trade executions, and feedback compilation:
```bash
backend\.venv\Scripts\python trading_agents/run_pipeline.py --mode full-sim
```

### 3. Run Individual Agent Modes
```bash
# Agent 1 & 2: Pre-Market News Ingestion & Order Sizing
backend\.venv\Scripts\python trading_agents/run_pipeline.py --mode pre-market

# Agent 3: Real-Time Price Polling & Exit Monitor
backend\.venv\Scripts\python trading_agents/run_pipeline.py --mode monitor

# Agent 4: Post-Market P&L & Fine-Tuning Compiler
backend\.venv\Scripts\python trading_agents/run_pipeline.py --mode post-market
```

### 4. View Latest Daily Report
```bash
backend\.venv\Scripts\python trading_agents/run_pipeline.py --report
```

### 5. Inspect Compiled Fine-Tuning Dataset
```bash
backend\.venv\Scripts\python trading_agents/run_pipeline.py --dataset
```

### 6. Start Autonomous Daily Scheduler Daemon (IST Cron)
```bash
backend\.venv\Scripts\python trading_agents/run_pipeline.py --mode daemon
```
Runs continuously in background:
- `08:30 AM IST`: Agent 1 Ingestion
- `09:00 AM IST`: Agent 2 Order Sizing
- `09:15 - 15:30 IST`: Agent 3 1-minute live tick loop
- `16:00 PM IST`: Agent 4 Daily Report & Dataset export

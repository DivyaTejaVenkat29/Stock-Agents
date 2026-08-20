# Stock Quarterly Forecast & Analytics Dashboard

A financial-terminal-style dashboard that pulls **live market data** (no mock data) from Yahoo Finance via `yfinance`, fits a lightweight ML forecast over quarterly revenue and net income, and streams live news with sentiment tags.

- **Frontend**: Next.js (App Router) · TypeScript · Tailwind CSS v4 · Recharts · Framer Motion · Lucide icons
- **Backend**: FastAPI · yfinance · pandas · numpy · scikit-learn · feedparser

## Architecture

```
Next.js (:4000)  ──rewrite /api/backend/*──▶  FastAPI (:5000)
                                               ├── services/financials.py   yfinance quarterly financials, earnings, key stats
                                               ├── services/forecaster.py   linear-regression trend + confidence bands + scenarios
                                               └── services/news.py         Google News RSS (news_app pattern) + sentiment scoring
```

## Run it

**1. Backend** (from `backend/`):

```bash
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt
.venv/Scripts/python -m uvicorn main:app --reload --port 5000
```

**2. Frontend** (project root):

```bash
npm install
npm run dev
```

Open http://localhost:4000. Search any Yahoo Finance ticker: `AAPL`, `NVDA`, `MSFT`, `RELIANCE.NS`, `INFY.NS`… Bare Indian tickers automatically retry with the `.NS` suffix.

## API

| Endpoint | Returns |
|---|---|
| `GET /api/stock/{symbol}` | Key stats, quarterly financials, earnings history, analyst consensus, and a 4-quarter forecast with 80% confidence bands and Optimistic / Base / Pessimistic scenarios |
| `GET /api/news/{symbol}?days=7` | Live news articles (Google News RSS) with per-article and aggregate sentiment |

## Features

- **Scenario toggle** (Optimistic / Base Case / Pessimistic) applied across metrics and charts
- **Forecast chart**: actual quarters vs. dashed forecast line inside a shaded confidence band, with a table view for accessibility
- **Metric cards**: expected revenue, net profit, EPS, and a model-confidence score derived from residual error variance
- **Scenario simulator**: sliders for extra revenue growth and net-margin change re-compute the forecast on the fly
- **News panel**: color-coded sentiment tags (emerald = positive, rose = negative) and an overall ticker sentiment score
- Dark terminal aesthetic, skeleton loaders while data is fetched

Forecasts are statistical trend extrapolations for exploration — not investment advice.

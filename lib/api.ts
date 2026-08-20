import type {
  LiveMarketGridResponse,
  NewsBundle,
  NewsRegimeAnalysisResponse,
  Nifty100TargetItem,
  PeerBenchmarkBundle,
  SectorHeatmapResponse,
  SectorTimeseriesResponse,
  StockBundle,
  StockChartResponse,
} from "./types";

const BASE = "/api/backend";

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { cache: "no-store" });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = body.detail;
    } catch {
      // keep default detail
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export function fetchStock(symbol: string): Promise<StockBundle> {
  return getJson<StockBundle>(`/stock/${encodeURIComponent(symbol)}`);
}

export function fetchPeers(symbol: string): Promise<PeerBenchmarkBundle> {
  return getJson<PeerBenchmarkBundle>(`/peers/${encodeURIComponent(symbol)}`);
}

export function fetchNifty100Targets(): Promise<Nifty100TargetItem[]> {
  return getJson<Nifty100TargetItem[]>("/nifty100/targets");
}

/** News + sentiment covering the last quarter (~90 days) to today. */
export function fetchNews(symbol: string): Promise<NewsBundle> {
  return getJson<NewsBundle>(`/news/${encodeURIComponent(symbol)}`);
}

/** Historical price behavior across 4 News and Macro Regimes */
export function fetchNewsRegimes(symbol: string): Promise<NewsRegimeAnalysisResponse> {
  return getJson<NewsRegimeAnalysisResponse>(`/analysis/news-regimes/${encodeURIComponent(symbol)}`);
}

/** Live/historical OHLCV candle chart data for real-time stock charts */
export function fetchStockChart(symbol: string, range: string = "1mo", interval?: string): Promise<StockChartResponse> {
  const query = new URLSearchParams({ range });
  if (interval) query.set("interval", interval);
  return getJson<StockChartResponse>(`/stock/chart/${encodeURIComponent(symbol)}?${query.toString()}`);
}

/** Real-time Indian sector heatmap and market breadth */
export function fetchSectorHeatmap(period: string = "1d"): Promise<SectorHeatmapResponse> {
  return getJson<SectorHeatmapResponse>(`/market/sector-heatmap?period=${encodeURIComponent(period)}`);
}

/** Standardized comparative stock price return time-series for a sector (from plot_stocks) */
export function fetchSectorTimeseries(sector: string, period: string = "1d"): Promise<SectorTimeseriesResponse> {
  const query = new URLSearchParams({ sector, period });
  return getJson<SectorTimeseriesResponse>(`/market/sector-timeseries?${query.toString()}`);
}

/** Bulk 1m/5m live intraday streaming candle charts (dash_apps.py equivalent) */
export function fetchLiveMarketGrid(sector: string = "Banking & Financials"): Promise<LiveMarketGridResponse> {
  const query = new URLSearchParams({ sector });
  return getJson<LiveMarketGridResponse>(`/market/live-grid?${query.toString()}`);
}




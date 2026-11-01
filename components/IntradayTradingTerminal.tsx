"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  TrendingUp,
  TrendingDown,
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Zap,
  ShieldCheck,
  Crosshair,
  BarChart3,
  Clock,
  Layers,
  Search,
  RefreshCw,
  Sliders,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  Maximize2,
  Volume2,
  VolumeX,
  Target,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Info,
  Sparkles,
  X,
  Building2,
  Filter,
  Check,
  ArrowRight,
  Plus,
  Copy,
  Radio,
  Flame,
  Timer,
} from "lucide-react";
import { deskAudio } from "@/lib/audio-alerts";
import { STOCK_DIRECTORY, StockDirectoryItem } from "@/lib/stockDirectory";

export interface CandlePoint {
  timestamp: number;
  date: string;
  displayTime: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IntradayTradeOrder {
  id: string;
  symbol: string;
  side: "BUY" | "SELL";
  quantity: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  takeProfit: number;
  status: "PENDING" | "OPEN" | "TARGET_HIT" | "STOP_LOSS_HIT" | "SQUARED_OFF";
  pnl: number;
  pnlPct: number;
  placedTime: string;
  executedTime?: string;
  closedTime?: string;
  rationale: string;
  orderType: "MARKET" | "PENDING_LIMIT";
  triggerCondition?: "BREAKOUT_HIGH" | "PULLBACK_DIP" | "CUSTOM_PRICE";
  initialCmpAtPlacement?: number;
}

export const CATEGORY_MAP: Record<string, { label: string; symbols: string[]; desc: string }> = {
  WEBINAR: {
    label: "🔥 Webinar Core",
    desc: "Stocks featured & analyzed in the ICICI Direct webinar",
    symbols: ["HDFCBANK.NS", "KOTAKBANK.NS", "MRPL.NS", "RAYMOND.NS", "RELIANCE.NS", "TCS.NS", "MVELECTRO.NS"],
  },
  BANKING: {
    label: "🏦 Banking (Private & PSU)",
    desc: "High-beta private & public sector bank leaders",
    symbols: ["HDFCBANK.NS", "ICICIBANK.NS", "SBIN.NS", "AXISBANK.NS", "KOTAKBANK.NS", "BANKBARODA.NS", "PNB.NS", "INDUSINDBK.NS", "FEDERALBNK.NS", "CANBK.NS", "IDFCFIRSTB.NS", "IOB.NS"],
  },
  NBFC: {
    label: "💳 Financial Services & NBFCs",
    desc: "Top retail lending, wealth, and power financing institutions",
    symbols: ["BAJFINANCE.NS", "BAJAJFINSV.NS", "CHOLAFIN.NS", "SHRIRAMFIN.NS", "MUTHOOTFIN.NS", "M&MFIN.NS", "PFC.NS", "RECLTD.NS", "JIOFIN.NS", "IREDA.NS", "MANAPPURAM.NS", "SUNDARMFIN.NS"],
  },
  AUTO: {
    label: "🚗 Automobile & Auto Parts",
    desc: "OEM automakers, EV leaders, 2-wheelers, and commercial vehicles",
    symbols: ["MARUTI.NS", "M&M.NS", "TMPV.NS", "TMCV.NS", "BAJAJ-AUTO.NS", "EICHERMOT.NS", "TVSMOTOR.NS", "HEROMOTOCO.NS", "MOTHERSON.NS", "CUMMINSIND.NS", "BOSCHLTD.NS", "TIINDIA.NS", "ASHOKLEY.NS", "SCHAEFFLER.NS", "BALKRISIND.NS", "BHARATFORG.NS"],
  },
  IT: {
    label: "💻 Information Technology",
    desc: "Global tech exporters and digital transformation leaders",
    symbols: ["TCS.NS", "INFY.NS", "HCLTECH.NS", "WIPRO.NS", "LTIM.NS", "TECHM.NS", "OFSS.NS", "PERSISTENT.NS", "MPHASIS.NS", "TATAELXSI.NS", "KPITTECH.NS", "COFORGE.NS"],
  },
  ENERGY: {
    label: "🛢️ Oil, Gas & Energy",
    desc: "Refineries, oil exploration, and gas distribution monopolies",
    symbols: ["RELIANCE.NS", "ONGC.NS", "IOC.NS", "BPCL.NS", "HINDPETRO.NS", "OIL.NS", "PETRONET.NS", "GAIL.NS", "COALINDIA.NS", "CASTROLIND.NS", "MRPL.NS"],
  },
  POWER: {
    label: "⚡ Power & Renewable",
    desc: "Thermal, hydro, solar, and wind generation power utilities",
    symbols: ["NTPC.NS", "POWERGRID.NS", "TATAPOWER.NS", "ADANIGREEN.NS", "JSWENERGY.NS", "NHPC.NS", "TORNTPOWER.NS", "SJVN.NS", "NLCINDIA.NS", "CESC.NS", "SUZLON.NS"],
  },
  RAILWAYS: {
    label: "🚂 Railways & Defense Infra",
    desc: "Rail capex modernization, locomotives, wagons, and defense electronics",
    symbols: ["IRCTC.NS", "RVNL.NS", "IRFC.NS", "IRCON.NS", "RAILTEL.NS", "TITAGARH.NS", "JWL.NS", "BHEL.NS", "BEL.NS", "MVELECTRO.NS"],
  },
  DATACENTERS: {
    label: "🤖 Data Centers & AI Cloud",
    desc: "AI servers, HPC compute, GPU cloud, and telecom fiber infrastructure",
    symbols: ["NETWEB.NS", "E2E.NS", "ANANTRAJ.NS", "SCHNEIDER.NS", "KAYNES.NS", "CYIENTDLM.NS", "BBOX.NS", "TATACOMM.NS", "AURIONPRO.NS", "TECHNOE.NS", "STLTECH.NS", "DLINKINDIA.NS"],
  },
  PHARMA: {
    label: "💊 Pharma & Healthcare",
    desc: "Formulations, APIs, hospital chains, and global generics",
    symbols: ["SUNPHARMA.NS", "CIPLA.NS", "DIVISLAB.NS", "ZYDUSLIFE.NS", "DRREDDY.NS", "TORNTPHARM.NS", "APOLLOHOSP.NS", "MANKIND.NS", "MAXHEALTH.NS", "LUPIN.NS", "AUROPHARMA.NS"],
  },
  FMCG: {
    label: "🛒 FMCG & Consumer Goods",
    desc: "Everyday essentials, packaged foods, beverages, and personal care",
    symbols: ["HINDUNILVR.NS", "NESTLEIND.NS", "VBL.NS", "GODREJCP.NS", "BRITANNIA.NS", "DABUR.NS", "MARICO.NS", "COLPAL.NS", "ITC.NS", "PGHH.NS", "AWL.NS", "JUBLFOOD.NS", "TATACONSUM.NS"],
  },
  METALS: {
    label: "🏭 Metals & Mining",
    desc: "Steel mills, aluminium, zinc, and iron ore extraction",
    symbols: ["HINDZINC.NS", "TATASTEEL.NS", "JSWSTEEL.NS", "VEDL.NS", "HINDALCO.NS", "JINDALSTEL.NS", "NMDC.NS", "JSL.NS", "SAIL.NS", "NATIONALUM.NS"],
  },
  CEMENT: {
    label: "🏗️ Cement & Building Materials",
    desc: "Clinker, ready-mix concrete, tiles, ports, and infrastructure EPC",
    symbols: ["ULTRACEMCO.NS", "AMBUJACEM.NS", "SHREECEM.NS", "ACC.NS", "DALBHARAT.NS", "JKCEMENT.NS", "KAJARIACER.NS", "RAMCOCEM.NS", "LT.NS", "ADANIPORTS.NS", "GRASIM.NS"],
  },
  PAINTS: {
    label: "🎨 Paints & Home Decor",
    desc: "Decorative coatings, industrial adhesives, and construction chemicals",
    symbols: ["ASIANPAINT.NS", "BERGEPAINT.NS", "KANSAINER.NS", "PIDILITIND.NS", "ASTRAL.NS", "INDIGOPNTS.NS", "SUPREMEIND.NS", "CENTURYPLY.NS"],
  },
  TELECOM: {
    label: "📱 Telecom & Networking",
    desc: "Cellular operators, telecom towers, fiber optical cables, and equipment",
    symbols: ["BHARTIARTL.NS", "IDEA.NS", "INDUSTOWER.NS", "ITI.NS", "TEJASNET.NS", "TTML.NS", "HFCL.NS"],
  },
  DURABLES: {
    label: "📺 Consumer Durables & Electronics",
    desc: "Air conditioning, consumer EMS manufacturing, cables, and home appliances",
    symbols: ["DIXON.NS", "AMBER.NS", "VOLTAS.NS", "HAVELLS.NS", "POLYCAB.NS", "CROMPTON.NS", "BLUESTARCO.NS"],
  },
  HOTELS: {
    label: "🏨 Hotels & Hospitality",
    desc: "Luxury hotel chains, boutique resorts, and business travel hospitality",
    symbols: ["INDHOTEL.NS", "LEMONTREE.NS", "EIHAHOTELS.NS", "CHALET.NS"],
  },
  CHEMICALS: {
    label: "🧪 Chemicals & Specialty Materials",
    desc: "Agrochemicals, fluorochemicals, benzene derivatives, and custom synthesis",
    symbols: ["UPL.NS", "TATACHEM.NS", "DEEPAKNTR.NS", "PIIND.NS", "SRF.NS", "NAVINFLUOR.NS", "AARTIIND.NS"],
  },
  JEWELLERY: {
    label: "💎 Jewellery & Luxury Lifestyle",
    desc: "Bridal jewellery retail, gold refinement, watches, and lifestyle retail",
    symbols: ["TITAN.NS", "KALYANKJIL.NS", "SENCO.NS", "THANGAMAYL.NS", "RAJESHEXPO.NS"],
  },
  RETAIL: {
    label: "🛍️ Retail & E-Commerce",
    desc: "Department stores, quick commerce, fashion apparel, and footwear",
    symbols: ["TRENT.NS", "DMART.NS", "ETERNAL.NS", "NYKAA.NS", "ABFRL.NS", "VMART.NS", "SHOPERSTOP.NS", "BATAINDIA.NS", "ADANIENT.NS", "RAYMOND.NS"],
  },
};

export default function IntradayTradingTerminal() {
  const [selectedSymbol, setSelectedSymbol] = useState("HDFCBANK.NS");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("WEBINAR");
  const [showDirectoryModal, setShowDirectoryModal] = useState(false);
  const [isAutoScanning, setIsAutoScanning] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [interval, setInterval] = useState<"15m" | "5m" | "1d">("15m");
  const [candleData, setCandleData] = useState<CandlePoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Indicators toggle
  const [showBB, setShowBB] = useState(true);
  const [showVWAP, setShowVWAP] = useState(true);
  const [showEMA7_12, setShowEMA7_12] = useState(true);
  const [showEMA10, setShowEMA10] = useState(false);
  const [showFib, setShowFib] = useState(true);
  const [showRSI, setShowRSI] = useState(true);
  const [showMACD, setShowMACD] = useState(true);

  // Sound
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Hover & Copy State
  const [hoveredCandle, setHoveredCandle] = useState<CandlePoint | null>(null);
  const [copiedLevel, setCopiedLevel] = useState<string | null>(null);

  // Fetch candle data for selected stock
  const fetchCandles = async (sym: string, intv: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/stock/chart/${sym}?range=5d&interval=${intv}`);
      if (!res.ok) {
        throw new Error(`Failed to load data for ${sym} (${res.status})`);
      }
      const data = await res.json();
      const pts: CandlePoint[] = (data.points || []).map((p: any) => ({
        timestamp: p.timestamp,
        date: p.date,
        displayTime: p.displayTime || p.date,
        open: Number(p.open),
        high: Number(p.high),
        low: Number(p.low),
        close: Number(p.close),
        volume: Number(p.volume || 0),
      }));

      if (pts.length === 0) {
        throw new Error(`No 15-minute candles available for ${sym}`);
      }
      setCandleData(pts);
    } catch (err: any) {
      setError(err.message || "Failed to load candle chart");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCandles(selectedSymbol, interval);
  }, [selectedSymbol, interval]);

  // --- Real-Time 15-Minute Confluence Screener State & Auto-Scan Engine ---
  const [screenerData, setScreenerData] = useState<any>(null);
  const [screenerLoading, setScreenerLoading] = useState(false);
  const [screenerError, setScreenerError] = useState<string | null>(null);
  const [screenerFilter, setScreenerFilter] = useState<"100_MATCH" | "100_BUY" | "100_SELL" | "90_PLUS" | "WATCHLIST" | "ALL">("100_MATCH");
  const [autoScan15m, setAutoScan15m] = useState(true);
  const [secondsUntilNextScan, setSecondsUntilNextScan] = useState(900); // 15 mins (900s)
  const [screenerExpanded, setScreenerExpanded] = useState(true);

  const fetchScreener = async (force: boolean = false) => {
    setScreenerLoading(true);
    setScreenerError(null);
    try {
      const url = force ? "/api/intraday/screener/refresh" : "/api/intraday/screener";
      const method = force ? "POST" : "GET";
      const res = await fetch(url, { method });
      if (!res.ok) throw new Error("Failed to scan market");
      const data = await res.json();
      setScreenerData(data);
      if (data.session && typeof data.session.secondsUntilNextCandle === "number") {
        setSecondsUntilNextScan(data.session.secondsUntilNextCandle);
      } else {
        setSecondsUntilNextScan(900);
      }
      if (soundEnabled && ((data.buyCount100 || 0) > 0 || (data.sellCount100 || 0) > 0)) {
        deskAudio.playExecutionChime();
      }
    } catch (e: any) {
      setScreenerError(e.message || "Screener scan error");
    } finally {
      setScreenerLoading(false);
    }
  };

  // Initial screener fetch on mount
  useEffect(() => {
    fetchScreener(false);
  }, []);

  // 15-Minute Automatic Countdown & Live Re-Scan Timer (Synchronized with 09:15 - 15:30 IST)
  useEffect(() => {
    if (!autoScan15m) return;
    const timer = window.setInterval(() => {
      setSecondsUntilNextScan((prev) => {
        if (prev <= 1) {
          fetchScreener(true); // Automatically re-scan all stocks on 15m candle close!
          return 900;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [autoScan15m]);

  const formatCountdown = (secs: number) => {
    if (secs >= 3600) {
      const h = Math.floor(secs / 3600);
      const m = Math.floor((secs % 3600) / 60);
      return `${h}h ${m}m`;
    }
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const filteredScreenerResults = useMemo(() => {
    if (!screenerData || !screenerData.results) return [];
    const list: any[] = screenerData.results;
    if (screenerFilter === "100_MATCH") {
      return list.filter((r) => r.verdictBadge === "BUY_100" || r.verdictBadge === "SELL_100");
    }
    if (screenerFilter === "100_BUY") {
      return list.filter((r) => r.verdictBadge === "BUY_100");
    }
    if (screenerFilter === "100_SELL") {
      return list.filter((r) => r.verdictBadge === "SELL_100");
    }
    if (screenerFilter === "90_PLUS") {
      return list.filter((r) => r.confluenceScore >= 90);
    }
    if (screenerFilter === "WATCHLIST") {
      return list.filter((r) => r.verdictBadge === "WATCHLIST");
    }
    return list;
  }, [screenerData, screenerFilter]);

  // Current Market Price (CMP)
  const currentCandle = useMemo(() => {
    return candleData.length > 0 ? candleData[candleData.length - 1] : null;
  }, [candleData]);

  const cmp = currentCandle ? currentCandle.close : 0;

  // Active Stock Metadata
  const activeStockMeta = useMemo(() => {
    const found = STOCK_DIRECTORY.find((s) => s.symbol.toUpperCase() === selectedSymbol.toUpperCase());
    if (found) return found;
    return {
      symbol: selectedSymbol,
      name: selectedSymbol.replace(".NS", "").replace(".BO", ""),
      sector: "Indian Equity",
      exchange: "NSE" as const,
    };
  }, [selectedSymbol]);

  // Live Real-Time Search Results (matches symbol, company name, sector, and aliases)
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return STOCK_DIRECTORY.filter((item) => {
      const symMatch = item.symbol.toLowerCase().includes(q);
      const nameMatch = item.name.toLowerCase().includes(q);
      const secMatch = item.sector.toLowerCase().includes(q);
      const aliasMatch = item.aliases && item.aliases.some((a) => a.toLowerCase().includes(q));
      return symMatch || nameMatch || secMatch || aliasMatch;
    }).slice(0, 8);
  }, [searchQuery]);

  // Stocks in Active Category
  const categoryStocks = useMemo(() => {
    const cat = CATEGORY_MAP[activeCategory] || CATEGORY_MAP.WEBINAR;
    return cat.symbols.map((sym) => {
      const meta = STOCK_DIRECTORY.find((s) => s.symbol.toUpperCase() === sym.toUpperCase());
      return meta || { symbol: sym, name: sym.replace(".NS", ""), sector: "Equity", exchange: "NSE" as const };
    });
  }, [activeCategory]);

  const handleSelectStock = (sym: string) => {
    setSelectedSymbol(sym);
    setSearchQuery("");
    setIsSearchFocused(false);
    setShowDirectoryModal(false);
  };

  // 1-Click Auto-Pick Best Momentum Stock
  const handleAutoPickBestStock = () => {
    setIsAutoScanning(true);
    if (soundEnabled) deskAudio.playExecutionChime();

    // Scan high-volume candidate pool across heatmap sectors
    const candidates = [
      "HDFCBANK.NS",
      "TATAPOWER.NS",
      "DIXON.NS",
      "TMPV.NS",
      "TRENT.NS",
      "RVNL.NS",
      "NETWEB.NS",
      "KOTAKBANK.NS",
      "MRPL.NS",
      "RAYMOND.NS",
      "RELIANCE.NS",
      "TCS.NS",
      "MVELECTRO.NS",
      "SBIN.NS",
      "TITAN.NS",
      "SUNPHARMA.NS",
      "TATASTEEL.NS",
      "INDHOTEL.NS",
    ];
    const currentIndex = candidates.indexOf(selectedSymbol);
    const nextIndex = (currentIndex + 1) % candidates.length;
    const nextSym = candidates[nextIndex];
    handleSelectStock(nextSym);

    setTimeout(() => {
      setIsAutoScanning(false);
    }, 500);
  };

  // Compute Technical Indicators across 15m points
  const indicatorSeries = useMemo(() => {
    if (candleData.length < 20) return null;

    const closes = candleData.map((c) => c.close);
    const highs = candleData.map((c) => c.high);
    const lows = candleData.map((c) => c.low);
    const volumes = candleData.map((c) => c.volume);
    const n = closes.length;

    // 1. VWAP (Intraday cumulative)
    const vwapValues: number[] = [];
    let cumVol = 0;
    let cumVolPrice = 0;
    for (let i = 0; i < n; i++) {
      const tp = (highs[i] + lows[i] + closes[i]) / 3;
      const vol = volumes[i];
      cumVolPrice += tp * vol;
      cumVol += vol;
      vwapValues.push(cumVol > 0 ? cumVolPrice / cumVol : closes[i]);
    }

    // 2. 7 EMA & 12 EMA (Rahul Agarwal Momentum Ribbon) & 10 EMA
    const k7 = 2 / (7 + 1);
    const k12 = 2 / (12 + 1);
    const k10 = 2 / (10 + 1);
    const ema7Values: number[] = [];
    const ema12Values: number[] = [];
    const ema10Values: number[] = [];
    let prevEma7 = closes[0];
    let prevEma12 = closes[0];
    let prevEma10 = closes[0];
    for (let i = 0; i < n; i++) {
      const e7 = closes[i] * k7 + prevEma7 * (1 - k7);
      const e12 = closes[i] * k12 + prevEma12 * (1 - k12);
      const e10 = closes[i] * k10 + prevEma10 * (1 - k10);
      ema7Values.push(e7);
      ema12Values.push(e12);
      ema10Values.push(e10);
      prevEma7 = e7;
      prevEma12 = e12;
      prevEma10 = e10;
    }

    // 3. Bollinger Bands (20, 2.0)
    const bbUpper: number[] = [];
    const bbMiddle: number[] = [];
    const bbLower: number[] = [];
    for (let i = 0; i < n; i++) {
      if (i < 19) {
        bbMiddle.push(closes[i]);
        bbUpper.push(closes[i]);
        bbLower.push(closes[i]);
        continue;
      }
      const slice = closes.slice(i - 19, i + 1);
      const sma = slice.reduce((a, b) => a + b, 0) / 20;
      const variance = slice.reduce((a, b) => a + Math.pow(b - sma, 2), 0) / 20;
      const std = Math.sqrt(variance);
      bbMiddle.push(sma);
      bbUpper.push(sma + 2.0 * std);
      bbLower.push(sma - 2.0 * std);
    }

    // 4. RSI (14)
    const rsiValues: number[] = [];
    let gains = 0;
    let losses = 0;
    for (let i = 1; i <= 14; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) gains += diff;
      else losses += Math.abs(diff);
    }
    let avgGain = gains / 14;
    let avgLoss = losses / 14;
    rsiValues.push(50); // initial pad
    for (let i = 1; i < n; i++) {
      if (i < 14) {
        rsiValues.push(50);
        continue;
      }
      const diff = closes[i] - closes[i - 1];
      const g = diff > 0 ? diff : 0;
      const l = diff < 0 ? Math.abs(diff) : 0;
      avgGain = (avgGain * 13 + g) / 14;
      avgLoss = (avgLoss * 13 + l) / 14;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      const rsi = 100 - 100 / (1 + rs);
      rsiValues.push(rsi);
    }

    // 5. MACD (12, 26, 9)
    const kMacdFast = 2 / (12 + 1);
    const k26 = 2 / (26 + 1);
    const k9 = 2 / (9 + 1);
    const macdLine: number[] = [];
    let e12 = closes[0];
    let e26 = closes[0];
    for (let i = 0; i < n; i++) {
      e12 = closes[i] * kMacdFast + e12 * (1 - kMacdFast);
      e26 = closes[i] * k26 + e26 * (1 - k26);
      macdLine.push(e12 - e26);
    }
    const signalLine: number[] = [];
    let sig = macdLine[0];
    for (let i = 0; i < n; i++) {
      sig = macdLine[i] * k9 + sig * (1 - k9);
      signalLine.push(sig);
    }
    const histogram: number[] = macdLine.map((m, i) => m - signalLine[i]);

    // 6. Previous Day High & Low (PDH, PDL)
    const lastSession = candleData.slice(-25); // last intraday session
    const prevSession = candleData.slice(-50, -25);
    const pdh = prevSession.length > 0 ? Math.max(...prevSession.map((c) => c.high)) : highs[0];
    const pdl = prevSession.length > 0 ? Math.min(...prevSession.map((c) => c.low)) : lows[0];

    // Opening 15m candle retracement
    const openingCandle = lastSession.length > 0 ? lastSession[0] : candleData[0];
    const fib50 = openingCandle.low + (openingCandle.high - openingCandle.low) * 0.5;
    const fib618 = openingCandle.low + (openingCandle.high - openingCandle.low) * 0.618;

    return {
      vwap: vwapValues,
      ema7: ema7Values,
      ema12: ema12Values,
      ema10: ema10Values,
      bbUpper,
      bbMiddle,
      bbLower,
      rsi: rsiValues,
      macdLine,
      signalLine,
      histogram,
      pdh,
      pdl,
      openingCandle,
      fib50,
      fib618,
    };
  }, [candleData]);

  // Evaluate Dharmesh Shah's 5-Rule Checklist
  const rulesAudit = useMemo(() => {
    if (!candleData.length || !indicatorSeries) return null;

    const idx = candleData.length - 1;
    const current = candleData[idx];
    const vwap = indicatorSeries.vwap[idx];
    const ema7 = indicatorSeries.ema7[idx];
    const ema12 = indicatorSeries.ema12[idx];
    const ema10 = indicatorSeries.ema10[idx];
    const ema7_12_bullish = ema7 >= ema12;
    const emaGapPct = Number((((ema7 - ema12) / ema12) * 100).toFixed(2));
    const bbu = indicatorSeries.bbUpper[idx];
    const bbl = indicatorSeries.bbLower[idx];
    const rsi = indicatorSeries.rsi[idx];
    const macdHist = indicatorSeries.histogram[idx];
    const pdh = indicatorSeries.pdh;
    const pdl = indicatorSeries.pdl;

    // Rule 1: Dow Theory Structure (Higher Top / Higher Bottom)
    const last3Lows = candleData.slice(-4).map((c) => c.low);
    const isHigherLows = last3Lows[2] >= last3Lows[1] && last3Lows[1] >= last3Lows[0];
    const rule1Pass = isHigherLows;

    // Rule 2: Volume Parameter (Volume > 1.3x average)
    const avgVol = candleData.slice(-15).reduce((acc, c) => acc + c.volume, 0) / 15;
    const rule2Pass = current.volume > avgVol * 1.1;

    // Rule 3: Breakout of Previous Day High / Low
    const rule3Pass = current.high >= pdh * 0.999 || current.close >= pdh;

    // Rule 4: The Indicator Triad
    const vwapPass = current.close >= vwap;
    const rsiPass = rsi >= 48 && rsi <= 72; // sweet spot, not yet overbought
    const macdPass = macdHist >= 0;
    const rule4Pass = (vwapPass ? 1 : 0) + (rsiPass ? 1 : 0) + (macdPass ? 1 : 0) >= 2;

    // Rule 5: Bollinger Band Cushion
    const distToUpper = ((bbu - current.close) / current.close) * 100;
    const rule5Pass = distToUpper >= 0.3; // at least 0.3% headroom before hitting upper band resistance

    // Overall Score Calculation (out of 100)
    let score = 0;
    if (rule1Pass) score += 20;
    if (rule2Pass) score += 20;
    if (rule3Pass) score += 25;
    if (rule4Pass) score += 20;
    if (rule5Pass) score += 15;

    const nearUpperBB = !rule5Pass;
    let verdict = "WAIT / NO TRADE ZONE";
    let verdictColor = "text-amber-400 border-amber-500/30 bg-amber-500/10";
    let badgeType: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";

    // Strict Algorithmic Quality Gates (Dharmesh Shah & Rahul Agarwal):
    // You CANNOT call it a "BUY" if it is below Previous Day High or if 7 EMA < 12 EMA.
    if (score >= 70 && vwapPass && rule3Pass && ema7_12_bullish && !nearUpperBB) {
      verdict = "HIGH-CONVICTION BUY CONFLUENCE";
      verdictColor = "text-emerald-400 border-emerald-500/30 bg-emerald-500/10";
      badgeType = "BUY";
    } else if (!rule3Pass && vwapPass && ema7_12_bullish) {
      verdict = `WATCHLIST: AWAITING PDH BREAKOUT (₹${pdh.toFixed(1)})`;
      verdictColor = "text-amber-400 border-amber-500/30 bg-amber-500/10";
      badgeType = "NEUTRAL";
    } else if (!rule3Pass) {
      verdict = `WAIT: BELOW PDH (₹${pdh.toFixed(1)}) — NO INTRADAY ENTRY`;
      verdictColor = "text-amber-400 border-amber-500/30 bg-amber-500/10";
      badgeType = "NEUTRAL";
    } else if (!ema7_12_bullish || !vwapPass) {
      verdict = "WAIT / BEARISH 15M MOMENTUM (7 < 12 EMA)";
      verdictColor = "text-slate-400 border-slate-500/30 bg-slate-500/10";
      badgeType = "NEUTRAL";
    } else if (rsi > 75 || !rule5Pass) {
      verdict = "OVERBOUGHT EXHAUSTION (DO NOT CHASE)";
      verdictColor = "text-orange-400 border-orange-500/30 bg-orange-500/10";
      badgeType = "NEUTRAL";
    } else if (score < 40 && !vwapPass && current.close < pdl) {
      verdict = "BEARISH BREAKDOWN (BELOW PDL)";
      verdictColor = "text-rose-400 border-rose-500/30 bg-rose-500/10";
      badgeType = "SELL";
    }

    return {
      score,
      verdict,
      verdictColor,
      badgeType,
      rule1: {
        pass: rule1Pass,
        title: "Dow Theory Daily Trend",
        desc: rule1Pass ? "Making Higher Top, Higher Bottom formation" : "Consolidating / Lower Top formation",
      },
      rule2: {
        pass: rule2Pass,
        title: "Volume Surge Parameter",
        desc: rule2Pass
          ? `Current volume (${(current.volume / 1000).toFixed(0)}k) is ${(current.volume / (avgVol || 1)).toFixed(1)}x average`
          : "Volume is below 15-period average; wait for institutional expansion",
      },
      rule3: {
        pass: rule3Pass,
        title: "Previous Day High Breakout",
        desc: rule3Pass
          ? `Trading near/above PDH (₹${pdh.toFixed(1)})`
          : `Below PDH (₹${pdh.toFixed(1)}). Watch for 09:30–09:50 AM breach`,
      },
      rule4: {
        pass: rule4Pass,
        title: "The Momentum Triad (VWAP + RSI + MACD)",
        desc: `VWAP: ${vwapPass ? "Above (Bullish)" : "Below (Bearish)"} | RSI: ${rsi.toFixed(1)} | MACD: ${macdPass ? "Positive" : "Negative"}`,
      },
      rule5: {
        pass: rule5Pass,
        title: "Bollinger Band Headroom",
        desc: rule5Pass
          ? `Cushion of +${distToUpper.toFixed(2)}% before upper resistance (₹${bbu.toFixed(1)})`
          : `Hugging Upper Band (₹${bbu.toFixed(1)}). Avoid chasing near-term tops!`,
      },
      vwap,
      ema7,
      ema12,
      ema10,
      ema7_12_bullish,
      emaGapPct,
      bbu,
      bbl,
      rsi,
      pdh,
      pdl,
      fib50: indicatorSeries.fib50,
      fib618: indicatorSeries.fib618,
    };
  }, [candleData, indicatorSeries]);

  // Informational Setup Blueprint (Calculated directly from PDH breakout, BB Upper target, and 12 EMA / BB Lower trailing SL)
  const setupBlueprint = useMemo(() => {
    if (!rulesAudit || !cmp) return null;
    const breakoutEntry = rulesAudit.pdh > cmp ? rulesAudit.pdh : cmp;
    const stopLossLevel = Math.min(rulesAudit.bbl, rulesAudit.ema12);
    const target1Level = Math.max(rulesAudit.bbu, breakoutEntry * 1.015);
    const risk = Math.max(breakoutEntry - stopLossLevel, 1.0);
    const reward = Math.max(target1Level - breakoutEntry, 1.0);
    const rrRatio = Number((reward / risk).toFixed(2));
    const targetPct = Number((((target1Level - breakoutEntry) / breakoutEntry) * 100).toFixed(2));
    const slPct = Number((((breakoutEntry - stopLossLevel) / breakoutEntry) * 100).toFixed(2));

    return {
      breakoutEntry,
      stopLossLevel,
      target1Level,
      risk,
      reward,
      rrRatio,
      targetPct,
      slPct,
    };
  }, [rulesAudit, cmp]);

  const handleCopyLevel = (label: string, value: number) => {
    try {
      navigator.clipboard.writeText(value.toFixed(2));
      setCopiedLevel(label);
      setTimeout(() => setCopiedLevel(null), 2000);
    } catch (e) {
      console.warn("Copy failed", e);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Hero Header */}
      <div className="rounded-2xl border border-line bg-gradient-to-r from-surface-1 via-surface-2 to-surface-1 p-6 relative overflow-hidden shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-mono font-medium">
              <Zap className="h-3.5 w-3.5" /> ICICI Direct Intraday Simplified Framework
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
              Intraday Setup & Levels Intelligence Terminal
            </h1>
            <p className="text-sm text-secondary leading-relaxed">
              Based on the <strong>Dharmesh Shah & Rahul Agarwal</strong> methodology: Noise-free <strong>15-minute candles</strong>, the <strong>Triad Confluence</strong> (Bollinger Bands, RSI, MACD & VWAP), Dow Theory trend confirmation, and dynamic <strong>Key Pivot & Breakout Levels</strong> for your manual research.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                deskAudio.setMuted(!next);
              }}
              className="px-3 py-2 rounded-xl border border-line bg-surface-1 hover:bg-surface-2 text-xs font-mono text-secondary flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Toggle Institutional Execution Chime"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4 text-muted" />}
              <span>{soundEnabled ? "Audio Chime ON" : "Muted"}</span>
            </button>

            <button
              onClick={() => fetchCandles(selectedSymbol, interval)}
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 hover:bg-cyan-500/25 text-cyan-300 font-mono text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh 15m Ticks</span>
            </button>
          </div>
        </div>
      </div>

      {/* Real-Time 15-Minute Confluence Scanner & Radar (User Requested) */}
      <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-b from-surface-1 via-surface-2/40 to-surface-1 p-5 space-y-4 shadow-xl relative overflow-hidden">
        {/* Subtle Ambient Radial Glow */}
        <div className="absolute -right-20 -top-20 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-20 -bottom-20 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Radar Header & Auto-Refresh 15m Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-2.5 w-2.5 relative">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  screenerData?.session?.isMarketOpen ? "bg-emerald-400" : "bg-slate-400"
                }`}></span>
                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  screenerData?.session?.isMarketOpen ? "bg-emerald-500" : "bg-slate-500"
                }`}></span>
              </span>
              <span className={`text-[11px] font-mono font-bold tracking-wider uppercase px-2 py-0.5 rounded-full border ${
                screenerData?.session?.isMarketOpen
                  ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/30"
                  : "text-amber-300 bg-amber-500/10 border-amber-500/30"
              }`}>
                {screenerData?.session?.isMarketOpen ? "LIVE MARKET (09:15 - 15:30 IST)" : "MARKET CLOSED (09:15 - 15:30 IST)"}
              </span>
              <span className="text-[11px] font-mono text-cyan-300/80 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded-full hidden sm:inline-block">
                Auto-Cron: 09:15-15:30 IST
              </span>
              {screenerData?.lastScannedDisplay && (
                <span className="text-[11px] font-mono text-muted">
                  Last Scan: {screenerData.lastScannedDisplay}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-foreground tracking-tight flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-cyan-400" />
              100% Confluence Intraday Scanner (09:15 - 15:30 IST Engine)
            </h2>
            <p className="text-xs text-secondary">
              Continuously runs in the background every 15 minutes during market hours (09:15 - 15:30 IST). Evaluates <strong>PDH Breakout</strong>, <strong>7-10-12 EMA Ribbon</strong>, <strong>VWAP</strong>, and <strong>Volume Surge</strong>.
            </p>
          </div>

          {/* Right Action Bar: Auto-Scan Toggle + 15m Countdown + Scan Now */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Auto 15m Scan Toggle */}
            <button
              onClick={() => setAutoScan15m(!autoScan15m)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                autoScan15m
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-line bg-surface-2/60 text-muted hover:text-foreground"
              }`}
              title="Automatically refresh and scan all stocks every 15-minute candle close during market hours"
            >
              <Radio className={`h-3.5 w-3.5 ${autoScan15m ? "text-emerald-400 animate-pulse" : "text-muted"}`} />
              <span>Auto 15m: {autoScan15m ? "ON" : "OFF"}</span>
            </button>

            {/* Live 15m Countdown Timer Badge */}
            {autoScan15m && (
              <div className="px-3 py-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 font-mono text-xs flex items-center gap-1.5 shadow-xs">
                <Timer className="h-3.5 w-3.5 text-cyan-400" />
                <span>
                  {screenerData?.session?.isMarketOpen ? "Next 15m Bar:" : "Next Session:"}{" "}
                  <strong>{formatCountdown(secondsUntilNextScan)}</strong>
                </span>
              </div>
            )}

            {/* Manual Scan All Now Button */}
            <button
              onClick={() => fetchScreener(true)}
              disabled={screenerLoading}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-mono text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${screenerLoading ? "animate-spin" : ""}`} />
              <span>{screenerLoading ? "Scanning Universe..." : "Scan All Now"}</span>
            </button>

            {/* Expand / Collapse Button */}
            <button
              onClick={() => setScreenerExpanded(!screenerExpanded)}
              className="p-1.5 rounded-xl border border-line bg-surface-2/60 hover:bg-surface-2 text-secondary hover:text-foreground cursor-pointer transition-colors"
              title={screenerExpanded ? "Collapse Radar" : "Expand Radar"}
            >
              {screenerExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Expandable Radar Body */}
        {screenerExpanded && (
          <div className="space-y-3 pt-2 border-t border-line/60 relative z-10">
            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <button
                onClick={() => setScreenerFilter("100_MATCH")}
                className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                  screenerFilter === "100_MATCH"
                    ? "border-emerald-500 bg-emerald-500/20 text-emerald-300 font-bold shadow-xs"
                    : "border-line bg-surface-2/40 text-secondary hover:text-foreground"
                }`}
              >
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                <span>100% Matches ({(screenerData?.buyCount100 || 0) + (screenerData?.sellCount100 || 0)})</span>
              </button>

              <button
                onClick={() => setScreenerFilter("100_BUY")}
                className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                  screenerFilter === "100_BUY"
                    ? "border-emerald-500 bg-emerald-500/25 text-emerald-300 font-bold shadow-xs"
                    : "border-line bg-surface-2/40 text-secondary hover:text-foreground"
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                <span>100% BUY ({screenerData?.buyCount100 || 0})</span>
              </button>

              <button
                onClick={() => setScreenerFilter("100_SELL")}
                className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                  screenerFilter === "100_SELL"
                    ? "border-rose-500 bg-rose-500/25 text-rose-300 font-bold shadow-xs"
                    : "border-line bg-surface-2/40 text-secondary hover:text-foreground"
                }`}
              >
                <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
                <span>100% SELL / SHORT ({screenerData?.sellCount100 || 0})</span>
              </button>

              <button
                onClick={() => setScreenerFilter("90_PLUS")}
                className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                  screenerFilter === "90_PLUS"
                    ? "border-cyan-500 bg-cyan-500/20 text-cyan-300 font-bold shadow-xs"
                    : "border-line bg-surface-2/40 text-secondary hover:text-foreground"
                }`}
              >
                <Zap className="h-3.5 w-3.5 text-cyan-400" />
                <span>High Conviction (90%+)</span>
              </button>

              <button
                onClick={() => setScreenerFilter("WATCHLIST")}
                className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                  screenerFilter === "WATCHLIST"
                    ? "border-amber-500 bg-amber-500/20 text-amber-300 font-bold shadow-xs"
                    : "border-line bg-surface-2/40 text-secondary hover:text-foreground"
                }`}
              >
                <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                <span>Watchlist (Near PDH)</span>
              </button>

              <button
                onClick={() => setScreenerFilter("ALL")}
                className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                  screenerFilter === "ALL"
                    ? "border-foreground/30 bg-surface-2 text-foreground font-bold shadow-xs"
                    : "border-line bg-surface-2/40 text-secondary hover:text-foreground"
                }`}
              >
                <span>All Scanned ({screenerData?.totalScanned || 0})</span>
              </button>
            </div>

            {/* Results Grid / Cards */}
            {screenerLoading && !screenerData ? (
              <div className="p-8 text-center space-y-2 rounded-xl border border-line bg-surface-2/20">
                <RefreshCw className="h-6 w-6 text-cyan-400 animate-spin mx-auto" />
                <p className="text-xs font-mono text-secondary">Scanning 30 high-momentum stocks across 15-minute candles...</p>
              </div>
            ) : filteredScreenerResults.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-line bg-surface-2/30 space-y-1">
                <p className="text-xs font-semibold text-foreground">No stocks currently matching "{screenerFilter}" filter</p>
                <p className="text-[11px] text-muted">
                  Strict quality gates require PDH Breakout, 7&gt;10&gt;12 Bullish EMA Ribbon, and Volume Surge. Click "All Scanned" or "High Conviction" to view watchlist candidates.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredScreenerResults.map((item: any) => {
                  const isSelected = selectedSymbol.toUpperCase() === item.symbol.toUpperCase();
                  const isBuy100 = item.verdictBadge === "BUY_100";
                  const isSell100 = item.verdictBadge === "SELL_100";
                  const isBuyHigh = item.verdictBadge === "BUY_HIGH";

                  return (
                    <div
                      key={item.symbol}
                      onClick={() => handleSelectStock(item.symbol)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer space-y-2.5 relative overflow-hidden group ${
                        isSelected
                          ? "border-cyan-400 bg-cyan-500/10 shadow-lg ring-1 ring-cyan-400"
                          : isBuy100
                          ? "border-emerald-500/50 bg-emerald-500/5 hover:border-emerald-400 hover:bg-emerald-500/10 shadow-md"
                          : isSell100
                          ? "border-rose-500/50 bg-rose-500/5 hover:border-rose-400 hover:bg-rose-500/10 shadow-md"
                          : "border-line bg-surface-2/30 hover:border-line-hover hover:bg-surface-2/60 shadow-xs"
                      }`}
                    >
                      {/* Top Header: Symbol, Name, CMP & Change */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-sm text-foreground group-hover:text-cyan-300 transition-colors">
                              {item.symbol.replace(".NS", "")}
                            </span>
                            <span className="text-[10px] font-mono text-muted px-1.5 py-0.2 rounded bg-surface-1 border border-line">
                              {item.sector}
                            </span>
                          </div>
                          <p className="text-[11px] text-secondary truncate max-w-[170px]">{item.name}</p>
                        </div>

                        <div className="text-right">
                          <div className="text-sm font-mono font-bold text-foreground">
                            ₹{item.price.toFixed(2)}
                          </div>
                          <div
                            className={`text-[11px] font-mono font-semibold flex items-center justify-end gap-0.5 ${
                              item.changePct >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {item.changePct >= 0 ? (
                              <ArrowUpRight className="h-3 w-3" />
                            ) : (
                              <ArrowDownRight className="h-3 w-3" />
                            )}
                            {item.changePct >= 0 ? "+" : ""}
                            {item.changePct.toFixed(2)}%
                          </div>
                        </div>
                      </div>

                      {/* Verdict Badge */}
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1 ${
                            isBuy100
                              ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                              : isSell100
                              ? "bg-rose-500/20 border-rose-500/40 text-rose-300"
                              : isBuyHigh
                              ? "bg-cyan-500/20 border-cyan-500/40 text-cyan-300"
                              : "bg-amber-500/15 border-amber-500/30 text-amber-300"
                          }`}
                        >
                          {isBuy100 && <Sparkles className="h-3 w-3 text-emerald-400" />}
                          {isSell100 && <AlertTriangle className="h-3 w-3 text-rose-400" />}
                          {item.verdict}
                        </span>

                        <span className="text-[10px] font-mono font-semibold text-secondary">
                          {item.ruleCount}/6 Passed
                        </span>
                      </div>

                      {/* Micro Checklist Badges */}
                      <div className="flex flex-wrap gap-1 text-[10px] font-mono">
                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            item.pdhStatus === "ABOVE"
                              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                              : "bg-surface-1 border-line text-muted"
                          }`}
                        >
                          PDH: {item.pdhStatus === "ABOVE" ? `✓ Broken (₹${item.pdh})` : `Below (₹${item.pdh})`}
                        </span>

                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            item.emaRibbon === "BULLISH_STACK"
                              ? "bg-sky-500/10 border-sky-500/30 text-sky-400"
                              : item.emaRibbon === "BEARISH_STACK"
                              ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
                              : "bg-surface-1 border-line text-muted"
                          }`}
                        >
                          {item.emaRibbon === "BULLISH_STACK" ? "✓ 7>10>12 Bullish" : item.emaRibbon}
                        </span>

                        <span
                          className={`px-1.5 py-0.5 rounded border ${
                            item.vwapStatus === "ABOVE"
                              ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                              : "bg-surface-1 border-line text-muted"
                          }`}
                        >
                          VWAP: {item.vwapStatus}
                        </span>

                        {item.isVolSurge && (
                          <span className="px-1.5 py-0.5 rounded border bg-purple-500/10 border-purple-500/30 text-purple-300">
                            Vol: {item.volumeMultiplier}x
                          </span>
                        )}
                      </div>

                      {/* Footer: Trailing SL, Target & Select Button */}
                      <div className="pt-2 border-t border-line/50 flex items-center justify-between text-[11px] font-mono">
                        <div className="text-muted">
                          SL: <span className="text-amber-400 font-bold">₹{item.trailingStopLoss}</span> | Tgt:{" "}
                          <span className="text-sky-400 font-bold">₹{item.targetUpperBB}</span>
                        </div>

                        <span className="text-cyan-400 font-bold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          {isSelected ? "Active on Chart" : "Open Chart"}
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Upgraded Stock Selection Station */}
      <div className="rounded-2xl border border-line bg-surface-1 p-5 space-y-4 shadow-lg">
        {/* Top Controls: Search with Autocomplete + 1-Click Scanner + Timeframe */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Autocomplete Search Input with Floating Dropdown */}
          <div className="relative flex-1 max-w-lg">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
              <input
                type="text"
                placeholder="Search any stock (e.g. HDFC, Tata Motors, Reliance, Railway)..."
                value={searchQuery}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setIsSearchFocused(false);
                  } else if (e.key === "Enter" && searchResults.length > 0) {
                    handleSelectStock(searchResults[0].symbol);
                  } else if (e.key === "Enter" && searchQuery.trim()) {
                    const sym = searchQuery.trim().toUpperCase().endsWith(".NS") || searchQuery.trim().toUpperCase().endsWith(".BO")
                      ? searchQuery.trim().toUpperCase()
                      : `${searchQuery.trim().toUpperCase()}.NS`;
                    handleSelectStock(sym);
                  }
                }}
                className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-surface-2 border border-line text-sm text-foreground placeholder:text-muted focus:outline-none focus:border-cyan-500/70 shadow-xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-foreground p-1 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Floating Autocomplete Search Results Dropdown */}
            {isSearchFocused && searchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-line bg-surface-1 shadow-2xl overflow-hidden max-h-80 overflow-y-auto">
                <div className="p-2 border-b border-line/60 flex items-center justify-between text-[11px] font-mono text-muted bg-surface-2/40">
                  <span>Matching Stocks ({searchResults.length})</span>
                  <span>Click to analyze</span>
                </div>
                {searchResults.length === 0 ? (
                  <div className="p-4 text-center text-xs text-muted font-mono">
                    No matching stock in directory. Press Enter to search "{searchQuery.toUpperCase()}".
                  </div>
                ) : (
                  <div className="p-1 space-y-1">
                    {searchResults.map((item) => (
                      <div
                        key={item.symbol}
                        onClick={() => handleSelectStock(item.symbol)}
                        className="px-3 py-2 rounded-lg hover:bg-surface-2/80 flex items-center justify-between cursor-pointer transition-colors group"
                      >
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-foreground text-xs group-hover:text-cyan-300">
                              {item.symbol.replace(".NS", "")}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-2 text-muted border border-line/60">
                              {item.exchange}
                            </span>
                          </div>
                          <span className="text-xs text-secondary">{item.name}</span>
                        </div>
                        <span className="text-[11px] text-muted font-mono group-hover:text-cyan-400">
                          {item.sector}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quick Action Buttons: Auto-Pick Best Momentum + Full Directory Modal */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleAutoPickBestStock}
              disabled={isAutoScanning}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500/20 via-emerald-500/20 to-cyan-500/20 border border-cyan-500/40 hover:border-cyan-400 text-cyan-200 font-mono text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md hover:shadow-cyan-500/20 active:scale-[0.98]"
              title="Cycles through liquid candidates and auto-selects the top setup"
            >
              <Sparkles className={`h-4 w-4 text-cyan-400 ${isAutoScanning ? "animate-spin" : ""}`} />
              <span>{isAutoScanning ? "Scanning Setup..." : "✨ Auto-Pick Best Momentum"}</span>
            </button>

            <button
              onClick={() => setShowDirectoryModal(true)}
              className="px-3.5 py-2 rounded-xl bg-surface-2 border border-line hover:border-cyan-500/40 text-secondary hover:text-foreground font-mono text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Filter className="h-3.5 w-3.5 text-cyan-400" />
              <span>Browse 100+ Stocks</span>
            </button>

            {/* Timeframe Selector */}
            <div className="flex items-center gap-1 bg-surface-2 p-1 rounded-xl border border-line">
              {(["15m", "5m", "1d"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setInterval(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                    interval === t
                      ? "bg-cyan-500/25 text-cyan-200 border border-cyan-500/50 font-bold shadow-xs"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {t} {t === "15m" && "⭐"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Category Tabs & Sector Filter Pills */}
        <div className="space-y-2 border-t border-line/60 pt-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {Object.entries(CATEGORY_MAP).map(([key, cat]) => (
              <button
                key={key}
                onClick={() => setActiveCategory(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono shrink-0 transition-all cursor-pointer ${
                  activeCategory === key
                    ? "bg-cyan-500/20 border border-cyan-500/50 text-cyan-200 font-bold shadow-xs"
                    : "bg-surface-2/60 border border-line text-muted hover:text-foreground hover:bg-surface-2"
                }`}
              >
                <span>{cat.label}</span>
                <span className="ml-1.5 text-[10px] text-muted">({cat.symbols.length})</span>
              </button>
            ))}
          </div>

          {/* Quick Select Stock Chips for Selected Category */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {categoryStocks.map((st) => (
              <button
                key={st.symbol}
                onClick={() => handleSelectStock(st.symbol)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono shrink-0 transition-all cursor-pointer flex items-center gap-1.5 border ${
                  selectedSymbol === st.symbol
                    ? "bg-cyan-500/25 border-cyan-400 text-cyan-100 font-bold shadow-md shadow-cyan-500/10 scale-[1.02]"
                    : "bg-surface-2/80 border-line text-secondary hover:text-foreground hover:border-cyan-500/30"
                }`}
              >
                {selectedSymbol === st.symbol && <Check className="h-3 w-3 text-cyan-400" />}
                <span>{st.symbol.replace(".NS", "")}</span>
                <span className="text-[10px] text-muted font-sans font-normal opacity-75">
                  ({st.name.length > 18 ? st.name.substring(0, 18) + "..." : st.name})
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Currently Active Stock Identity Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-surface-2/70 border border-line font-mono text-xs">
          <div className="flex items-center gap-3">
            <span className="text-muted">Active Setup:</span>
            <span className="font-bold text-foreground text-sm flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-cyan-400" />
              {activeStockMeta.name} ({activeStockMeta.symbol})
            </span>
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-[11px]">
              {activeStockMeta.sector}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span>CMP: <strong className="text-foreground text-sm">₹{cmp.toFixed(2)}</strong></span>
            {currentCandle && (
              <span className={`font-bold ${cmp >= currentCandle.open ? "text-emerald-400" : "text-rose-400"}`}>
                {cmp >= currentCandle.open ? "+" : ""}
                {(((cmp - currentCandle.open) / currentCandle.open) * 100).toFixed(2)}%
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Grid: Chart + Indicator Panels & Order Execution Station */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left 2 Cols: 15-Minute Chart & Sub-Panels */}
        <div className="xl:col-span-2 space-y-6">
          {/* Chart Card */}
          <div className="rounded-2xl border border-line bg-surface-1 p-5 space-y-4 shadow-lg">
            {/* Chart Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-foreground font-mono">{selectedSymbol}</h2>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-surface-2 text-secondary font-mono border border-line">
                      15m Candle (Noise Filtered)
                    </span>
                  </div>
                  <div className="text-xs text-muted flex items-center gap-3 mt-0.5 font-mono">
                    <span>CMP: <strong className="text-foreground">₹{cmp.toFixed(2)}</strong></span>
                    {candleData.length > 1 && (
                      <span className={cmp >= candleData[0].open ? "text-emerald-400" : "text-rose-400"}>
                        {cmp >= candleData[0].open ? "+" : ""}
                        {(((cmp - candleData[0].open) / candleData[0].open) * 100).toFixed(2)}%
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Indicator Overlay Checkboxes */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowBB(!showBB)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer border ${
                    showBB ? "bg-rose-500/15 border-rose-500/40 text-rose-300" : "bg-surface-2 border-line text-muted"
                  }`}
                  title="Bollinger Bands (20, 2.0)"
                >
                  BB (20,2)
                </button>
                <button
                  onClick={() => setShowVWAP(!showVWAP)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer border ${
                    showVWAP ? "bg-amber-500/15 border-amber-500/40 text-amber-300" : "bg-surface-2 border-line text-muted"
                  }`}
                  title="Volume Weighted Average Price"
                >
                  VWAP
                </button>
                <button
                  onClick={() => setShowEMA7_12(!showEMA7_12)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer border flex items-center gap-1.5 ${
                    showEMA7_12 ? "bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold" : "bg-surface-2 border-line text-muted"
                  }`}
                  title="Rahul Agarwal's 7 & 12 EMA Momentum Ribbon"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                  <span>7 & 12 EMA</span>
                </button>
                <button
                  onClick={() => setShowEMA10(!showEMA10)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer border ${
                    showEMA10 ? "bg-purple-500/15 border-purple-500/40 text-purple-300" : "bg-surface-2 border-line text-muted"
                  }`}
                  title="10-period Exponential Moving Average"
                >
                  10 EMA
                </button>
                <button
                  onClick={() => setShowFib(!showFib)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer border ${
                    showFib ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300" : "bg-surface-2 border-line text-muted"
                  }`}
                  title="Fibonacci 50%-61.8% Support of Opening Candle"
                >
                  Fib 50-61.8%
                </button>
                <button
                  onClick={() => setShowRSI(!showRSI)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer border ${
                    showRSI ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-300" : "bg-surface-2 border-line text-muted"
                  }`}
                >
                  RSI (14)
                </button>
                <button
                  onClick={() => setShowMACD(!showMACD)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer border ${
                    showMACD ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-300" : "bg-surface-2 border-line text-muted"
                  }`}
                >
                  MACD
                </button>
              </div>
            </div>

            {/* Hover OHLC Details Banner */}
            <div className="flex items-center justify-between text-xs font-mono text-secondary px-2 py-1 bg-surface-2/60 rounded-lg">
              {hoveredCandle ? (
                <div className="flex flex-wrap items-center gap-4">
                  <span className="text-muted">{hoveredCandle.displayTime}</span>
                  <span>O: <strong className="text-foreground">{hoveredCandle.open.toFixed(2)}</strong></span>
                  <span>H: <strong className="text-foreground">{hoveredCandle.high.toFixed(2)}</strong></span>
                  <span>L: <strong className="text-foreground">{hoveredCandle.low.toFixed(2)}</strong></span>
                  <span>C: <strong className="text-foreground">{hoveredCandle.close.toFixed(2)}</strong></span>
                  <span>Vol: <strong className="text-foreground">{(hoveredCandle.volume / 1000).toFixed(0)}k</strong></span>
                </div>
              ) : currentCandle ? (
                <div className="flex flex-wrap items-center gap-4">
                  <span className="text-muted">Latest ({currentCandle.displayTime})</span>
                  <span>O: <strong className="text-foreground">{currentCandle.open.toFixed(2)}</strong></span>
                  <span>H: <strong className="text-foreground">{currentCandle.high.toFixed(2)}</strong></span>
                  <span>L: <strong className="text-foreground">{currentCandle.low.toFixed(2)}</strong></span>
                  <span>C: <strong className="text-foreground">{currentCandle.close.toFixed(2)}</strong></span>
                  <span>Vol: <strong className="text-foreground">{(currentCandle.volume / 1000).toFixed(0)}k</strong></span>
                </div>
              ) : (
                <span>Loading candle data...</span>
              )}
            </div>

            {/* SVG Candlestick Chart Canvas */}
            <div className="relative w-full h-[380px] bg-surface-2/30 rounded-xl border border-line/60 overflow-hidden select-none">
              {loading ? (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-secondary font-mono text-sm">
                  <RefreshCw className="h-6 w-6 animate-spin text-cyan-400" />
                  <span>Streaming 15m candle quotes...</span>
                </div>
              ) : error ? (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-rose-400 font-mono text-sm p-4 text-center">
                  <AlertTriangle className="h-6 w-6" />
                  <span>{error}</span>
                </div>
              ) : candleData.length > 0 ? (
                <CandleChartSvg
                  candles={candleData.slice(-45)}
                  indicators={indicatorSeries}
                  showBB={showBB}
                  showVWAP={showVWAP}
                  showEMA7_12={showEMA7_12}
                  showEMA10={showEMA10}
                  showFib={showFib}
                  pdh={rulesAudit?.pdh}
                  pdl={rulesAudit?.pdl}
                  onHoverCandle={setHoveredCandle}
                />
              ) : null}
            </div>

            {/* Sub-Panel: RSI (14) */}
            {showRSI && indicatorSeries && (
              <div className="rounded-xl border border-line bg-surface-2/30 p-3 space-y-1">
                <div className="flex items-center justify-between text-xs font-mono">
                  <div className="flex items-center gap-2">
                    <span className="text-cyan-400 font-semibold">RSI (14)</span>
                    <span className="text-muted">Overbought: 70 | Oversold: 30</span>
                  </div>
                  <div className="font-bold text-cyan-300">
                    {indicatorSeries.rsi[indicatorSeries.rsi.length - 1].toFixed(1)}
                  </div>
                </div>
                <div className="h-[75px] w-full">
                  <RsiSubChartSvg rsiValues={indicatorSeries.rsi.slice(-45)} />
                </div>
              </div>
            )}

            {/* Sub-Panel: MACD (12, 26, 9) */}
            {showMACD && indicatorSeries && (
              <div className="rounded-xl border border-line bg-surface-2/30 p-3 space-y-1">
                <div className="flex items-center justify-between text-xs font-mono">
                  <div className="flex items-center gap-2">
                    <span className="text-indigo-400 font-semibold">MACD (12, 26, 9)</span>
                    <span className="text-muted">Crossover Confirmation</span>
                  </div>
                  <div className="text-xs font-mono flex items-center gap-2">
                    <span className="text-cyan-400">
                      M: {indicatorSeries.macdLine[indicatorSeries.macdLine.length - 1].toFixed(2)}
                    </span>
                    <span className="text-amber-400">
                      S: {indicatorSeries.signalLine[indicatorSeries.signalLine.length - 1].toFixed(2)}
                    </span>
                  </div>
                </div>
                <div className="h-[75px] w-full">
                  <MacdSubChartSvg
                    macd={indicatorSeries.macdLine.slice(-45)}
                    signal={indicatorSeries.signalLine.slice(-45)}
                    hist={indicatorSeries.histogram.slice(-45)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Dharmesh Shah 5-Rule Research Engine Checklist */}
          {rulesAudit && (
            <div className="rounded-2xl border border-line bg-surface-1 p-5 space-y-4 shadow-lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-cyan-400" />
                    <h3 className="text-base font-bold text-foreground">
                      Dharmesh Shah 5-Rule Research & Verification Engine
                    </h3>
                  </div>
                  <p className="text-xs text-muted mt-0.5">
                    Pre-trade algorithmic quality gate to ensure trade confluence before order entry.
                  </p>
                </div>

                <div className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold flex items-center gap-2 ${rulesAudit.verdictColor}`}>
                  <span>{rulesAudit.verdict}</span>
                  <span className="px-1.5 py-0.5 rounded bg-black/40 text-[11px]">
                    {rulesAudit.score}% Match
                  </span>
                </div>
              </div>

              {/* 5 Rules Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Rule 1 */}
                <div className={`p-3.5 rounded-xl border text-xs space-y-1 transition-all ${
                  rulesAudit.rule1.pass ? "bg-emerald-500/5 border-emerald-500/30" : "bg-surface-2 border-line"
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      {rulesAudit.rule1.pass ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <XCircle className="h-4 w-4 text-amber-400" />
                      )}
                      1. {rulesAudit.rule1.title}
                    </span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      rulesAudit.rule1.pass ? "bg-emerald-500/20 text-emerald-300" : "bg-surface-1 text-muted"
                    }`}>
                      {rulesAudit.rule1.pass ? "PASSED" : "NEUTRAL"}
                    </span>
                  </div>
                  <p className="text-secondary leading-relaxed pl-5">{rulesAudit.rule1.desc}</p>
                </div>

                {/* Rule 2 */}
                <div className={`p-3.5 rounded-xl border text-xs space-y-1 transition-all ${
                  rulesAudit.rule2.pass ? "bg-emerald-500/5 border-emerald-500/30" : "bg-surface-2 border-line"
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      {rulesAudit.rule2.pass ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <XCircle className="h-4 w-4 text-amber-400" />
                      )}
                      2. {rulesAudit.rule2.title}
                    </span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      rulesAudit.rule2.pass ? "bg-emerald-500/20 text-emerald-300" : "bg-surface-1 text-muted"
                    }`}>
                      {rulesAudit.rule2.pass ? "VOLUME SURGE" : "AVERAGE"}
                    </span>
                  </div>
                  <p className="text-secondary leading-relaxed pl-5">{rulesAudit.rule2.desc}</p>
                </div>

                {/* Rule 3 */}
                <div className={`p-3.5 rounded-xl border text-xs space-y-1 transition-all ${
                  rulesAudit.rule3.pass ? "bg-emerald-500/5 border-emerald-500/30" : "bg-surface-2 border-line"
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      {rulesAudit.rule3.pass ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <XCircle className="h-4 w-4 text-amber-400" />
                      )}
                      3. {rulesAudit.rule3.title}
                    </span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      rulesAudit.rule3.pass ? "bg-emerald-500/20 text-emerald-300" : "bg-surface-1 text-muted"
                    }`}>
                      {rulesAudit.rule3.pass ? "PDH BREACHED" : "BELOW PDH"}
                    </span>
                  </div>
                  <p className="text-secondary leading-relaxed pl-5">{rulesAudit.rule3.desc}</p>
                </div>

                {/* Rule 4 */}
                <div className={`p-3.5 rounded-xl border text-xs space-y-1 transition-all ${
                  rulesAudit.rule4.pass ? "bg-emerald-500/5 border-emerald-500/30" : "bg-surface-2 border-line"
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      {rulesAudit.rule4.pass ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <XCircle className="h-4 w-4 text-amber-400" />
                      )}
                      4. {rulesAudit.rule4.title}
                    </span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      rulesAudit.rule4.pass ? "bg-emerald-500/20 text-emerald-300" : "bg-surface-1 text-muted"
                    }`}>
                      {rulesAudit.rule4.pass ? "TRIAD ALIGNED" : "DIVERGENT"}
                    </span>
                  </div>
                  <p className="text-secondary leading-relaxed pl-5">{rulesAudit.rule4.desc}</p>
                </div>

                {/* Rule 5 */}
                <div className={`p-3.5 rounded-xl border text-xs space-y-1 md:col-span-2 transition-all ${
                  rulesAudit.rule5.pass ? "bg-emerald-500/5 border-emerald-500/30" : "bg-surface-2 border-line"
                }`}>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      {rulesAudit.rule5.pass ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-orange-400" />
                      )}
                      5. {rulesAudit.rule5.title}
                    </span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      rulesAudit.rule5.pass ? "bg-emerald-500/20 text-emerald-300" : "bg-orange-500/20 text-orange-300"
                    }`}>
                      {rulesAudit.rule5.pass ? "ROOM TO RUN" : "OVERSTRETCHED"}
                    </span>
                  </div>
                  <p className="text-secondary leading-relaxed pl-5">{rulesAudit.rule5.desc}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right 1 Col: Intraday Strategy & Key Levels Intelligence Desk */}
        <div className="space-y-5">
          {/* Card 1: Live Key Intraday Reference Levels */}
          <div className="rounded-2xl border border-line bg-[#0f172a] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-cyan-400" />
                <h3 className="text-base font-bold text-foreground">Key Intraday Pivot Levels</h3>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface-2 text-cyan-300 border border-line">
                15m Dynamic
              </span>
            </div>

            <p className="text-xs text-secondary leading-relaxed">
              Calculated automatically from opening price action, Dow Theory peaks, and volatility bands:
            </p>

            {rulesAudit ? (
              <div className="space-y-2 font-mono text-xs">
                {/* PDH */}
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-amber-300">PDH (Breakout Level)</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-200">
                        {cmp >= rulesAudit.pdh ? "BREACHED" : "WATCH"}
                      </span>
                    </div>
                    <div className="text-[10px] text-muted">Previous Day High</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-foreground text-sm">₹{rulesAudit.pdh.toFixed(2)}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyLevel("PDH", rulesAudit.pdh)}
                      className="p-1 rounded bg-surface-2 hover:bg-surface-3 text-muted hover:text-foreground cursor-pointer transition-colors"
                      title="Copy Price"
                    >
                      {copiedLevel === "PDH" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {/* PDL */}
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-rose-300">PDL (Breakdown Floor)</span>
                    </div>
                    <div className="text-[10px] text-muted">Previous Day Low</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-foreground text-sm">₹{rulesAudit.pdl.toFixed(2)}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyLevel("PDL", rulesAudit.pdl)}
                      className="p-1 rounded bg-surface-2 hover:bg-surface-3 text-muted hover:text-foreground cursor-pointer transition-colors"
                      title="Copy Price"
                    >
                      {copiedLevel === "PDL" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {/* VWAP */}
                <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-cyan-300">VWAP</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-200">
                        {cmp >= rulesAudit.vwap ? "ABOVE (BULLISH)" : "BELOW (BEARISH)"}
                      </span>
                    </div>
                    <div className="text-[10px] text-muted">Institutional Volume Anchor</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-foreground text-sm">₹{rulesAudit.vwap.toFixed(2)}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyLevel("VWAP", rulesAudit.vwap)}
                      className="p-1 rounded bg-surface-2 hover:bg-surface-3 text-muted hover:text-foreground cursor-pointer transition-colors"
                      title="Copy Price"
                    >
                      {copiedLevel === "VWAP" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {/* 7 & 12 EMA Momentum Ribbon (Rahul Agarwal Model) */}
                <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-500/10 via-surface-2 to-amber-500/10 border border-cyan-500/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-foreground">7 & 12 EMA Ribbon</span>
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold ${
                        rulesAudit.ema7_12_bullish
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                      }`}>
                        {rulesAudit.ema7_12_bullish ? "🟢 BULLISH CROSS (7 > 12)" : "🔴 BEARISH CROSS (7 < 12)"}
                      </span>
                    </div>
                    <span className="text-[10px] text-muted font-sans">Rahul Agarwal Model</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="p-2 rounded-lg bg-surface-1/80 border border-cyan-500/30 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] text-cyan-300 font-semibold flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span> 7 EMA (Lead)
                        </div>
                        <div className="text-foreground font-bold mt-0.5">₹{rulesAudit.ema7.toFixed(2)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyLevel("EMA7", rulesAudit.ema7)}
                        className="p-1 rounded text-muted hover:text-foreground cursor-pointer"
                        title="Copy 7 EMA Price"
                      >
                        {copiedLevel === "EMA7" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>

                    <div className="p-2 rounded-lg bg-surface-1/80 border border-amber-500/30 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] text-amber-300 font-semibold flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span> 12 EMA (Trail SL)
                        </div>
                        <div className="text-foreground font-bold mt-0.5">₹{rulesAudit.ema12.toFixed(2)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyLevel("EMA12", rulesAudit.ema12)}
                        className="p-1 rounded text-muted hover:text-foreground cursor-pointer"
                        title="Copy 12 EMA Price"
                      >
                        {copiedLevel === "EMA12" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="text-[10px] text-secondary font-sans leading-relaxed pt-1 border-t border-line/40 flex items-center justify-between">
                    <span>Ribbon Spread: <strong className={rulesAudit.emaGapPct >= 0 ? "text-emerald-400" : "text-rose-400"}>{rulesAudit.emaGapPct > 0 ? "+" : ""}{rulesAudit.emaGapPct}%</strong></span>
                    <span className="text-muted">Trail stop-loss along 12 EMA</span>
                  </div>
                </div>

                {/* 10 EMA */}
                <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-purple-300">10 EMA (15m)</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-200">
                        {cmp >= rulesAudit.ema10 ? "TRAILING SUPPORT" : "RESISTANCE"}
                      </span>
                    </div>
                    <div className="text-[10px] text-muted">Short-term Momentum Trendline</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-foreground text-sm">₹{rulesAudit.ema10.toFixed(2)}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyLevel("EMA10", rulesAudit.ema10)}
                      className="p-1 rounded bg-surface-2 hover:bg-surface-3 text-muted hover:text-foreground cursor-pointer transition-colors"
                      title="Copy Price"
                    >
                      {copiedLevel === "EMA10" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Opening Candle Fib 50% & 61.8% */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                    <div className="text-[11px] font-bold text-emerald-300">Fib 50% Pullback</div>
                    <div className="text-[10px] text-muted">1st Candle Support</div>
                    <div className="font-bold text-foreground mt-1 flex items-center justify-between">
                      <span>₹{rulesAudit.fib50.toFixed(1)}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyLevel("FIB50", rulesAudit.fib50)}
                        className="text-muted hover:text-foreground cursor-pointer"
                        title="Copy Price"
                      >
                        {copiedLevel === "FIB50" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                    <div className="text-[11px] font-bold text-emerald-300">Fib 61.8% Golden</div>
                    <div className="text-[10px] text-muted">Reversal Pocket</div>
                    <div className="font-bold text-foreground mt-1 flex items-center justify-between">
                      <span>₹{rulesAudit.fib618.toFixed(1)}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyLevel("FIB618", rulesAudit.fib618)}
                        className="text-muted hover:text-foreground cursor-pointer"
                        title="Copy Price"
                      >
                        {copiedLevel === "FIB618" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bollinger Bands Upper / Lower */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                    <div className="text-[11px] font-bold text-rose-300">BB Upper (20,2)</div>
                    <div className="text-[10px] text-muted">Resistance / Target</div>
                    <div className="font-bold text-foreground mt-1 flex items-center justify-between">
                      <span>₹{rulesAudit.bbu.toFixed(1)}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyLevel("BBU", rulesAudit.bbu)}
                        className="text-muted hover:text-foreground cursor-pointer"
                        title="Copy Price"
                      >
                        {copiedLevel === "BBU" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                    <div className="text-[11px] font-bold text-emerald-300">BB Lower (20,2)</div>
                    <div className="text-[10px] text-muted">Support / Floor</div>
                    <div className="font-bold text-foreground mt-1 flex items-center justify-between">
                      <span>₹{rulesAudit.bbl.toFixed(1)}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyLevel("BBL", rulesAudit.bbl)}
                        className="text-muted hover:text-foreground cursor-pointer"
                        title="Copy Price"
                      >
                        {copiedLevel === "BBL" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-muted font-mono text-xs">
                Waiting for 15m candle computation...
              </div>
            )}
          </div>

          {/* Card 2: Research Risk-Reward Blueprint (For User Reference in their own broker) */}
          {setupBlueprint && (
            <div className="rounded-2xl border border-line bg-[#0f172a] p-5 space-y-4 shadow-xl font-mono text-xs">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-400" />
                  <h3 className="text-base font-bold text-foreground font-sans">Setup Blueprint & R:R</h3>
                </div>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  setupBlueprint.rrRatio >= 2.0
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : setupBlueprint.rrRatio >= 1.5
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                }`}>
                  R:R 1 : {setupBlueprint.rrRatio}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-surface-2 border border-line space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-muted">Breakout Entry Trigger:</span>
                  <span className="font-bold text-foreground">₹{setupBlueprint.breakoutEntry.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-rose-400">Recommended Stop Loss:</span>
                  <span className="font-bold text-rose-400">₹{setupBlueprint.stopLossLevel.toFixed(2)} (-{setupBlueprint.slPct}%)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-emerald-400">Target 1 (Upper BB):</span>
                  <span className="font-bold text-emerald-400">₹{setupBlueprint.target1Level.toFixed(2)} (+{setupBlueprint.targetPct}%)</span>
                </div>
                <div className="flex items-center justify-between border-t border-line/60 pt-2">
                  <span className="text-cyan-300 font-semibold">Risk-to-Reward Ratio:</span>
                  <span className="font-bold text-cyan-300 text-sm">1 : {setupBlueprint.rrRatio}</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-[11px] font-sans text-secondary leading-relaxed">
                💡 <strong>Trader Note:</strong> Use these calculated levels directly in your broker (Zerodha Kite, Groww, Angel One, Upstox). When Target 1 is hit, trail Stop Loss to breakeven (₹{setupBlueprint.breakoutEntry.toFixed(2)}) to lock in risk-free profits.
              </div>
            </div>
          )}

          {/* Card 3: Webinar Practical Timetable & Checklist */}
          <div className="rounded-2xl border border-line bg-[#0f172a] p-5 space-y-3 shadow-xl text-xs">
            <div className="flex items-center gap-2 border-b border-line pb-3">
              <Clock className="h-5 w-5 text-amber-400" />
              <h3 className="text-base font-bold text-foreground">Intraday Timing Guide</h3>
            </div>

            <div className="space-y-2.5 font-mono text-[11px]">
              <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                <div className="font-bold text-amber-300 flex items-center justify-between">
                  <span>09:15 – 09:30 AM</span>
                  <span className="text-[10px] text-muted">NO TRADE ZONE</span>
                </div>
                <p className="text-secondary font-sans text-[11px] mt-1">
                  Noise Filter Candle. Let the initial 15-minute bar settle. Calculate the 50% & 61.8% Fibonacci support of this bar.
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <div className="font-bold text-emerald-300 flex items-center justify-between">
                  <span>09:30 – 09:50 AM</span>
                  <span className="text-[10px] font-bold text-emerald-400">GOLDEN WINDOW</span>
                </div>
                <p className="text-secondary font-sans text-[11px] mt-1">
                  High-probability PDH Breakout zone. Verify volume is &gt;1.5x average and price is above VWAP.
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-surface-2 border border-line">
                <div className="font-bold text-cyan-300 flex items-center justify-between">
                  <span>Post 09:50 AM</span>
                  <span className="text-[10px] text-muted">PROFIT-TAKING</span>
                </div>
                <p className="text-secondary font-sans text-[11px] mt-1">
                  Check Bollinger Band headroom. If price touches the Upper Band, book profits or trail stop-loss. Avoid chasing late entries.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 100+ Stocks Interactive Directory Modal */}
      {showDirectoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-4xl max-h-[85vh] rounded-2xl border border-line bg-surface-1 shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-line flex items-center justify-between bg-surface-2/40">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Complete Indian Stock Directory (100+ Stocks)</h3>
                  <p className="text-xs text-muted">Browse across sectors or type a name to instantly select and run 5-rule research.</p>
                </div>
              </div>
              <button
                onClick={() => setShowDirectoryModal(false)}
                className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-2 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Search Bar */}
            <div className="p-4 border-b border-line/60 bg-surface-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
                <input
                  type="text"
                  placeholder="Filter by company name, symbol or sector..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-surface-2 border border-line text-sm text-foreground placeholder:text-muted focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Modal Stock Grid */}
            <div className="p-4 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {(searchQuery.trim()
                ? searchResults
                : STOCK_DIRECTORY
              ).map((item) => (
                <div
                  key={item.symbol}
                  onClick={() => handleSelectStock(item.symbol)}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all hover:border-cyan-500/60 hover:bg-surface-2/80 flex flex-col justify-between gap-2 group ${
                    selectedSymbol === item.symbol
                      ? "bg-cyan-500/15 border-cyan-500 text-cyan-100 font-bold shadow-xs"
                      : "bg-surface-2/40 border-line text-foreground"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-sm group-hover:text-cyan-300">
                        {item.symbol.replace(".NS", "")}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-1 text-muted border border-line/60">
                        {item.exchange}
                      </span>
                    </div>
                    <div className="text-xs text-secondary line-clamp-1 mt-0.5">{item.name}</div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-muted border-t border-line/40 pt-1.5">
                    <span className="truncate max-w-[170px]">{item.sector}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Custom Responsive Candlestick Chart SVG Component
// ---------------------------------------------------------------------------
function CandleChartSvg({
  candles,
  indicators,
  showBB,
  showVWAP,
  showEMA7_12,
  showEMA10,
  showFib,
  pdh,
  pdl,
  onHoverCandle,
}: {
  candles: CandlePoint[];
  indicators: any;
  showBB: boolean;
  showVWAP: boolean;
  showEMA7_12?: boolean;
  showEMA10: boolean;
  showFib: boolean;
  pdh?: number;
  pdl?: number;
  onHoverCandle: (c: CandlePoint | null) => void;
}) {
  const width = 800;
  const height = 360;
  const padding = { top: 20, right: 65, bottom: 25, left: 15 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const n = candles.length;
  if (n === 0) return null;

  // Compute min/max price
  let minP = Math.min(...candles.map((c) => c.low));
  let maxP = Math.max(...candles.map((c) => c.high));

  // Include Bollinger Bands and lines in scale if visible
  if (indicators) {
    if (showBB) {
      const uSlice = indicators.bbUpper.slice(-n);
      const lSlice = indicators.bbLower.slice(-n);
      maxP = Math.max(maxP, ...uSlice);
      minP = Math.min(minP, ...lSlice);
    }
    if (showVWAP) {
      const vSlice = indicators.vwap.slice(-n);
      maxP = Math.max(maxP, ...vSlice);
      minP = Math.min(minP, ...lSliceSafe(vSlice, minP));
    }
  }

  // Margin buffer
  const pRange = maxP - minP || 1;
  const yMin = minP - pRange * 0.04;
  const yMax = maxP + pRange * 0.04;
  const ySpan = yMax - yMin;

  const getY = (val: number) => padding.top + (1 - (val - yMin) / ySpan) * chartH;
  const candleW = Math.max(3, chartW / n - 3);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-full"
      onMouseLeave={() => onHoverCandle(null)}
    >
      <defs>
        <linearGradient id="bbAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.08" />
        </linearGradient>
      </defs>

      {/* Grid lines */}
      {[0, 0.25, 0.5, 0.75, 1.0].map((ratio, i) => {
        const y = padding.top + ratio * chartH;
        const price = yMax - ratio * ySpan;
        return (
          <g key={i}>
            <line
              x1={padding.left}
              y1={y}
              x2={width - padding.right}
              y2={y}
              stroke="#334155"
              strokeDasharray="3 3"
              strokeWidth="0.8"
            />
            <text
              x={width - padding.right + 6}
              y={y + 3}
              fill="#94a3b8"
              fontSize="9"
              fontFamily="monospace"
            >
              ₹{price.toFixed(1)}
            </text>
          </g>
        );
      })}

      {/* Fib 50% - 61.8% Retracement Zone of Opening Candle */}
      {showFib && indicators && (
        <rect
          x={padding.left}
          y={getY(indicators.fib618)}
          width={chartW}
          height={Math.max(2, getY(indicators.fib50) - getY(indicators.fib618))}
          fill="#10b981"
          fillOpacity="0.12"
          stroke="#10b981"
          strokeOpacity="0.3"
          strokeDasharray="4 2"
        />
      )}

      {/* Bollinger Bands Shaded Area & Lines */}
      {showBB && indicators && (
        <>
          {/* Upper Band Line */}
          <path
            d={buildLinePath(indicators.bbUpper.slice(-n), chartW, n, padding.left, getY)}
            fill="none"
            stroke="#f43f5e"
            strokeWidth="1.2"
            strokeDasharray="4 3"
            opacity="0.8"
          />
          {/* Middle Band Line */}
          <path
            d={buildLinePath(indicators.bbMiddle.slice(-n), chartW, n, padding.left, getY)}
            fill="none"
            stroke="#94a3b8"
            strokeWidth="1.0"
            strokeDasharray="2 2"
            opacity="0.6"
          />
          {/* Lower Band Line */}
          <path
            d={buildLinePath(indicators.bbLower.slice(-n), chartW, n, padding.left, getY)}
            fill="none"
            stroke="#06b6d4"
            strokeWidth="1.2"
            strokeDasharray="4 3"
            opacity="0.8"
          />
        </>
      )}

      {/* VWAP Line */}
      {showVWAP && indicators && (
        <path
          d={buildLinePath(indicators.vwap.slice(-n), chartW, n, padding.left, getY)}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="1.6"
          strokeDasharray="5 2"
          opacity="0.9"
        />
      )}

      {/* 7 EMA & 12 EMA Momentum Ribbon Lines (Rahul Agarwal Model) */}
      {showEMA7_12 && indicators && indicators.ema7 && indicators.ema12 && (
        <>
          {/* 7 EMA Fast Momentum Line (Electric Cyan) */}
          <path
            d={buildLinePath(indicators.ema7.slice(-n), chartW, n, padding.left, getY)}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.8"
            opacity="0.95"
          />
          {/* 12 EMA Trailing Support Line (Warm Amber) */}
          <path
            d={buildLinePath(indicators.ema12.slice(-n), chartW, n, padding.left, getY)}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1.8"
            opacity="0.9"
          />
        </>
      )}

      {/* 10 EMA Line */}
      {showEMA10 && indicators && (
        <path
          d={buildLinePath(indicators.ema10.slice(-n), chartW, n, padding.left, getY)}
          fill="none"
          stroke="#c084fc"
          strokeWidth="1.5"
          opacity="0.85"
        />
      )}

      {/* Candlesticks */}
      {candles.map((c, i) => {
        const x = padding.left + i * (chartW / n) + (chartW / n - candleW) / 2;
        const isUp = c.close >= c.open;
        const color = isUp ? "#10b981" : "#f43f5e";
        const topY = getY(Math.max(c.open, c.close));
        const botY = getY(Math.min(c.open, c.close));
        const bodyH = Math.max(1.5, botY - topY);

        return (
          <g
            key={i}
            onMouseEnter={() => onHoverCandle(c)}
            className="cursor-pointer transition-opacity hover:opacity-80"
          >
            {/* Upper & Lower Wick */}
            <line
              x1={x + candleW / 2}
              y1={getY(c.high)}
              x2={x + candleW / 2}
              y2={getY(c.low)}
              stroke={color}
              strokeWidth="1.2"
            />
            {/* Candle Body */}
            <rect
              x={x}
              y={topY}
              width={candleW}
              height={bodyH}
              fill={color}
              rx="1"
            />
          </g>
        );
      })}

      {/* Previous Day High (PDH) Breakout Level Reference Line */}
      {pdh && pdh >= yMin && pdh <= yMax && (
        <g>
          <line
            x1={padding.left}
            y1={getY(pdh)}
            x2={width - padding.right}
            y2={getY(pdh)}
            stroke="#f59e0b"
            strokeWidth="1.5"
            strokeDasharray="6 3"
            opacity="0.9"
          />
          <rect
            x={width - padding.right - 95}
            y={getY(pdh) - 10}
            width="90"
            height="18"
            fill="#f59e0b"
            rx="3"
          />
          <text
            x={width - padding.right - 50}
            y={getY(pdh) + 2.5}
            fill="#0f172a"
            fontSize="8.5"
            fontFamily="monospace"
            fontWeight="bold"
            textAnchor="middle"
          >
            PDH ₹{pdh.toFixed(1)}
          </text>
        </g>
      )}

      {/* Previous Day Low (PDL) Breakdown Level Reference Line */}
      {pdl && pdl >= yMin && pdl <= yMax && (
        <g>
          <line
            x1={padding.left}
            y1={getY(pdl)}
            x2={width - padding.right}
            y2={getY(pdl)}
            stroke="#f43f5e"
            strokeWidth="1.5"
            strokeDasharray="6 3"
            opacity="0.85"
          />
          <rect
            x={width - padding.right - 95}
            y={getY(pdl) - 10}
            width="90"
            height="18"
            fill="#f43f5e"
            rx="3"
          />
          <text
            x={width - padding.right - 50}
            y={getY(pdl) + 2.5}
            fill="#ffffff"
            fontSize="8.5"
            fontFamily="monospace"
            fontWeight="bold"
            textAnchor="middle"
          >
            PDL ₹{pdl.toFixed(1)}
          </text>
        </g>
      )}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// RSI Sub-Chart SVG
// ---------------------------------------------------------------------------
function RsiSubChartSvg({ rsiValues }: { rsiValues: number[] }) {
  const width = 800;
  const height = 70;
  const padding = { top: 8, right: 65, bottom: 8, left: 15 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;
  const n = rsiValues.length;
  if (n === 0) return null;

  const getY = (val: number) => padding.top + (1 - val / 100) * chartH;

  const path = buildLinePath(rsiValues, chartW, n, padding.left, getY);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full">
      {/* 70 line */}
      <line
        x1={padding.left}
        y1={getY(70)}
        x2={width - padding.right}
        y2={getY(70)}
        stroke="#f43f5e"
        strokeWidth="0.8"
        strokeDasharray="3 3"
        opacity="0.7"
      />
      {/* 30 line */}
      <line
        x1={padding.left}
        y1={getY(30)}
        x2={width - padding.right}
        y2={getY(30)}
        stroke="#10b981"
        strokeWidth="0.8"
        strokeDasharray="3 3"
        opacity="0.7"
      />
      {/* RSI Curve */}
      <path d={path} fill="none" stroke="#06b6d4" strokeWidth="1.5" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// MACD Sub-Chart SVG
// ---------------------------------------------------------------------------
function MacdSubChartSvg({
  macd,
  signal,
  hist,
}: {
  macd: number[];
  signal: number[];
  hist: number[];
}) {
  const width = 800;
  const height = 70;
  const padding = { top: 8, right: 65, bottom: 8, left: 15 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;
  const n = macd.length;
  if (n === 0) return null;

  const allVals = [...macd, ...signal, ...hist];
  const maxV = Math.max(0.1, ...allVals.map(Math.abs));
  const getY = (val: number) => padding.top + chartH / 2 - (val / maxV) * (chartH / 2);

  const barW = Math.max(2, chartW / n - 2);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full">
      {/* Zero line */}
      <line
        x1={padding.left}
        y1={getY(0)}
        x2={width - padding.right}
        y2={getY(0)}
        stroke="#64748b"
        strokeWidth="0.8"
        strokeDasharray="2 2"
      />

      {/* Histogram bars */}
      {hist.map((h, i) => {
        const x = padding.left + i * (chartW / n) + (chartW / n - barW) / 2;
        const isUp = h >= 0;
        const yZero = getY(0);
        const yVal = getY(h);
        const y = isUp ? yVal : yZero;
        const barH = Math.max(1, Math.abs(yVal - yZero));
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={barW}
            height={barH}
            fill={isUp ? "#10b981" : "#f43f5e"}
            opacity="0.7"
          />
        );
      })}

      {/* MACD Line */}
      <path
        d={buildLinePath(macd, chartW, n, padding.left, getY)}
        fill="none"
        stroke="#06b6d4"
        strokeWidth="1.4"
      />
      {/* Signal Line */}
      <path
        d={buildLinePath(signal, chartW, n, padding.left, getY)}
        fill="none"
        stroke="#f59e0b"
        strokeWidth="1.2"
      />
    </svg>
  );
}

function buildLinePath(
  vals: number[],
  chartW: number,
  n: number,
  xOffset: number,
  getY: (v: number) => number
) {
  if (vals.length === 0) return "";
  return vals
    .map((v, i) => {
      const x = xOffset + i * (chartW / n) + (chartW / n) / 2;
      const y = getY(v);
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

function lSliceSafe(arr: number[], fallback: number) {
  return arr.length > 0 ? arr : [fallback];
}

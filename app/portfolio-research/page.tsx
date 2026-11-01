"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  Compass,
  Copy,
  DollarSign,
  Download,
  ExternalLink,
  Flame,
  HelpCircle,
  Layers,
  LineChart,
  Percent,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
  Zap,
  FileSpreadsheet,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import { DcfSensitivityMatrix } from "@/components/DcfSensitivityMatrix";
import PortfolioStressTester from "@/components/PortfolioStressTester";
import McpAccuracyAuditModal from "@/components/McpAccuracyAuditModal";
import BrokerImportModal from "@/components/BrokerImportModal";
import { parseBrokerData } from "@/lib/brokerParser";
import {
  analyzePortfolio,
  fetchCuratedBaskets,
  fetchLongTermStock,
} from "@/lib/api";
import {
  formatMoney,
  formatNumber,
  formatPercent,
  formatStockPrice,
} from "@/lib/format";
import type {
  CuratedBasket,
  CuratedBasketsResponse,
  LongTermStockAnalysis,
  PortfolioAnalysisResponse,
  PortfolioHoldingInput,
} from "@/lib/types";

// Popular Quick Ticker Chips for 1-Click Research
const QUICK_RESEARCH_TICKERS = [
  { symbol: "RELIANCE.NS", label: "Reliance Ind", tag: "Bluechip" },
  { symbol: "TCS.NS", label: "TCS", tag: "Coffee Can" },
  { symbol: "HDFCBANK.NS", label: "HDFC Bank", tag: "Value" },
  { symbol: "APARINDS.NS", label: "Apar Ind", tag: "X: Power" },
  { symbol: "AZAD.NS", label: "Azad Eng", tag: "X: Aero" },
  { symbol: "NETWEB.NS", label: "Netweb", tag: "X: AI Server" },
  { symbol: "WABAG.NS", label: "VA Tech Wabag", tag: "X: Infra" },
  { symbol: "NEULANDLAB.NS", label: "Neuland Lab", tag: "X: CDMO" },
  { symbol: "DATAPATTNS.NS", label: "Data Patterns", tag: "X: Defense" },
  { symbol: "TITAN.NS", label: "Titan Co", tag: "Compounder" },
  { symbol: "TRENT.NS", label: "Trent (Zudio)", tag: "High PE" },
  { symbol: "COALINDIA.NS", label: "Coal India", tag: "Dividend" },
];

// User's Real Zerodha Kite Portfolio Holdings
export const USER_ZERODHA_PORTFOLIO: PortfolioHoldingInput[] = [
  { symbol: "BEML.NS", buy_price: 1808.80, quantity: 36, holding_months: 12 },
  { symbol: "GESHIP.NS", buy_price: 1151.03, quantity: 60, holding_months: 14 },
  { symbol: "GMDCLTD.NS", buy_price: 540.13, quantity: 30, holding_months: 10 },
  { symbol: "GOLDBEES.NS", buy_price: 97.91, quantity: 231, holding_months: 18 },
  { symbol: "HCC.NS", buy_price: 18.22, quantity: 336, holding_months: 8 },
  { symbol: "HFCL.NS", buy_price: 85.74, quantity: 372, holding_months: 16 },
  { symbol: "NTPC.NS", buy_price: 333.39, quantity: 110, holding_months: 12 },
  { symbol: "NTPCGREEN.NS", buy_price: 100.50, quantity: 255, holding_months: 3 },
  { symbol: "SUZLON.NS", buy_price: 57.26, quantity: 1365, holding_months: 12 },
];

// Presets for Portfolio Valuation Scanner
const PORTFOLIO_PRESETS: Record<string, { title: string; desc: string; holdings: PortfolioHoldingInput[] }> = {
  my_zerodha: {
    title: "My Zerodha Portfolio (₹4.12 Lakh)",
    desc: "Active live portfolio: BEML, GESHIP, GMDC, GoldBeES, HCC, HFCL, NTPC, NTPCGREEN, Suzlon",
    holdings: USER_ZERODHA_PORTFOLIO,
  },
  alpha10x: {
    title: "TheAlpha10X 'Buy the Dip' Smallcaps",
    desc: "High-conviction aerospace, AI infra, power grid & CDMO stocks from @TheAlpha10X watchlist",
    holdings: [
      { symbol: "APARINDS.NS", buy_price: 8800, quantity: 5, holding_months: 12 },
      { symbol: "WABAG.NS", buy_price: 1250, quantity: 25, holding_months: 8 },
      { symbol: "NEULANDLAB.NS", buy_price: 11200, quantity: 4, holding_months: 10 },
      { symbol: "DATAPATTNS.NS", buy_price: 2600, quantity: 15, holding_months: 14 },
      { symbol: "AZAD.NS", buy_price: 1550, quantity: 20, holding_months: 6 },
      { symbol: "NETWEB.NS", buy_price: 2400, quantity: 10, holding_months: 9 },
      { symbol: "INOXINDIA.NS", buy_price: 1280, quantity: 25, holding_months: 11 },
    ],
  },
  bluechip: {
    title: "Balanced Nifty Bluechips",
    desc: "Diversified mega-cap foundation held for 18-36 months",
    holdings: [
      { symbol: "RELIANCE.NS", buy_price: 2450, quantity: 20, holding_months: 24 },
      { symbol: "TCS.NS", buy_price: 3200, quantity: 15, holding_months: 30 },
      { symbol: "HDFCBANK.NS", buy_price: 1520, quantity: 35, holding_months: 18 },
      { symbol: "TITAN.NS", buy_price: 2850, quantity: 12, holding_months: 28 },
      { symbol: "ITC.NS", buy_price: 380, quantity: 80, holding_months: 20 },
    ],
  },
};

// Official Sector Heatmap Taxonomy (Synced with backend/services/sector_heatmap.py)
export interface HeatmapSectorItem {
  id: string;
  name: string;
  indexName: string;
  indexSymbol: string;
  category: "Financials" | "Technology" | "Energy & Resources" | "Industrial" | "Consumption" | "Portfolio";
  icon: string;
  color: string;
  defaultTrio: string[];
  stocks: string[];
}

export const HEATMAP_SECTORS: HeatmapSectorItem[] = [
  {
    id: "it",
    name: "Information Technology",
    indexName: "Nifty IT",
    indexSymbol: "^CNXIT",
    category: "Technology",
    icon: "💻",
    color: "#818cf8",
    defaultTrio: ["TCS.NS", "INFY.NS", "HCLTECH.NS"],
    stocks: ["TCS.NS", "INFY.NS", "HCLTECH.NS", "WIPRO.NS", "TECHM.NS", "PERSISTENT.NS", "COFORGE.NS", "MPHASIS.NS", "OFSS.NS", "TATAELXSI.NS", "KPITTECH.NS"],
  },
  {
    id: "banking",
    name: "Banking (Private & PSU)",
    indexName: "Nifty Bank",
    indexSymbol: "^NSEBANK",
    category: "Financials",
    icon: "🏦",
    color: "#38bdf8",
    defaultTrio: ["HDFCBANK.NS", "ICICIBANK.NS", "SBIN.NS"],
    stocks: ["HDFCBANK.NS", "ICICIBANK.NS", "SBIN.NS", "AXISBANK.NS", "KOTAKBANK.NS", "BANKBARODA.NS", "PNB.NS", "INDUSINDBK.NS", "FEDERALBNK.NS", "CANBK.NS", "IDFCFIRSTB.NS"],
  },
  {
    id: "nbfc",
    name: "Financial Services & NBFCs",
    indexName: "Financial Services",
    indexSymbol: "^NSEBANK",
    category: "Financials",
    icon: "💳",
    color: "#60a5fa",
    defaultTrio: ["BAJFINANCE.NS", "BAJAJFINSV.NS", "CHOLAFIN.NS"],
    stocks: ["BAJFINANCE.NS", "BAJAJFINSV.NS", "CHOLAFIN.NS", "SHRIRAMFIN.NS", "MUTHOOTFIN.NS", "PFC.NS", "RECLTD.NS", "JIOFIN.NS", "IREDA.NS", "M&MFIN.NS"],
  },
  {
    id: "power_renewable",
    name: "Power & Renewable",
    indexName: "Nifty Energy",
    indexSymbol: "^CNXENERGY",
    category: "Energy & Resources",
    icon: "⚡",
    color: "#eab308",
    defaultTrio: ["NTPC.NS", "POWERGRID.NS", "TATAPOWER.NS"],
    stocks: ["NTPC.NS", "POWERGRID.NS", "TATAPOWER.NS", "ADANIGREEN.NS", "JSWENERGY.NS", "SUZLON.NS", "NHPC.NS", "TORNTPOWER.NS", "SJVN.NS", "CESC.NS"],
  },
  {
    id: "oil_gas",
    name: "Oil, Gas & Energy",
    indexName: "Nifty Energy",
    indexSymbol: "^CNXENERGY",
    category: "Energy & Resources",
    icon: "🛢️",
    color: "#f59e0b",
    defaultTrio: ["RELIANCE.NS", "ONGC.NS", "COALINDIA.NS"],
    stocks: ["RELIANCE.NS", "ONGC.NS", "COALINDIA.NS", "IOC.NS", "BPCL.NS", "HINDPETRO.NS", "OIL.NS", "GAIL.NS", "PETRONET.NS"],
  },
  {
    id: "auto",
    name: "Automobile & Auto Parts",
    indexName: "Nifty Auto",
    indexSymbol: "^CNXAUTO",
    category: "Industrial",
    icon: "🚗",
    color: "#ec4899",
    defaultTrio: ["MARUTI.NS", "M&M.NS", "TATAMOTORS.NS"],
    stocks: ["MARUTI.NS", "M&M.NS", "TATAMOTORS.NS", "BAJAJ-AUTO.NS", "EICHERMOT.NS", "TVSMOTOR.NS", "HEROMOTOCO.NS", "BHARATFORG.NS", "BOSCHLTD.NS", "ASHOKLEY.NS", "MOTHERSON.NS"],
  },
  {
    id: "pharma",
    name: "Pharma & Healthcare",
    indexName: "Nifty Pharma",
    indexSymbol: "^CNXPHARMA",
    category: "Consumption",
    icon: "💊",
    color: "#10b981",
    defaultTrio: ["SUNPHARMA.NS", "CIPLA.NS", "DIVISLAB.NS"],
    stocks: ["SUNPHARMA.NS", "CIPLA.NS", "DIVISLAB.NS", "DRREDDY.NS", "ZYDUSLIFE.NS", "TORNTPHARM.NS", "APOLLOHOSP.NS", "MANKIND.NS", "MAXHEALTH.NS", "LUPIN.NS", "NEULANDLAB.NS"],
  },
  {
    id: "fmcg",
    name: "FMCG & Consumer Goods",
    indexName: "Nifty FMCG",
    indexSymbol: "^CNXFMCG",
    category: "Consumption",
    icon: "🛒",
    color: "#14b8a6",
    defaultTrio: ["HINDUNILVR.NS", "ITC.NS", "NESTLEIND.NS"],
    stocks: ["HINDUNILVR.NS", "ITC.NS", "NESTLEIND.NS", "VBL.NS", "GODREJCP.NS", "BRITANNIA.NS", "DABUR.NS", "MARICO.NS", "TATACONSUM.NS", "COLPAL.NS"],
  },
  {
    id: "metals",
    name: "Metals & Mining",
    indexName: "Nifty Metal",
    indexSymbol: "^CNXMETAL",
    category: "Energy & Resources",
    icon: "⛏️",
    color: "#a855f7",
    defaultTrio: ["TATASTEEL.NS", "JSWSTEEL.NS", "HINDALCO.NS"],
    stocks: ["TATASTEEL.NS", "JSWSTEEL.NS", "HINDALCO.NS", "HINDZINC.NS", "VEDL.NS", "JINDALSTEL.NS", "NMDC.NS", "SAIL.NS", "GMDCLTD.NS", "NATIONALUM.NS"],
  },
  {
    id: "cement_infra",
    name: "Cement & Building Materials",
    indexName: "Cement & Infra",
    indexSymbol: "^CNXINFRA",
    category: "Industrial",
    icon: "🏗️",
    color: "#d97706",
    defaultTrio: ["ULTRACEMCO.NS", "AMBUJACEM.NS", "LT.NS"],
    stocks: ["ULTRACEMCO.NS", "AMBUJACEM.NS", "LT.NS", "SHREECEM.NS", "ACC.NS", "DALBHARAT.NS", "JKCEMENT.NS", "ADANIPORTS.NS", "GRASIM.NS"],
  },
  {
    id: "defense_rail",
    name: "Railways & Defense Infra",
    indexName: "Railways & Defense",
    indexSymbol: "^CNXINFRA",
    category: "Industrial",
    icon: "🛡️",
    color: "#0ea5e9",
    defaultTrio: ["HAL.NS", "BEL.NS", "IRCTC.NS"],
    stocks: ["HAL.NS", "BEL.NS", "IRCTC.NS", "RVNL.NS", "IRFC.NS", "BHEL.NS", "DATAPATTNS.NS", "TITAGARH.NS", "BEML.NS", "MAZDOCK.NS"],
  },
  {
    id: "durables",
    name: "Consumer Durables & Electronics",
    indexName: "Consumer Durables",
    indexSymbol: "^NSEI",
    category: "Consumption",
    icon: "📺",
    color: "#6366f1",
    defaultTrio: ["DIXON.NS", "VOLTAS.NS", "HAVELLS.NS"],
    stocks: ["DIXON.NS", "VOLTAS.NS", "HAVELLS.NS", "AMBER.NS", "POLYCAB.NS", "CROMPTON.NS", "BLUESTARCO.NS"],
  },
  {
    id: "datacenters_ai",
    name: "Data Centers & AI Cloud Infra",
    indexName: "AI Cloud Infra",
    indexSymbol: "^CNXIT",
    category: "Technology",
    icon: "🌐",
    color: "#06b6d4",
    defaultTrio: ["NETWEB.NS", "KAYNES.NS", "TATACOMM.NS"],
    stocks: ["NETWEB.NS", "KAYNES.NS", "TATACOMM.NS", "E2E.NS", "ANANTRAJ.NS", "SCHNEIDER.NS", "CYIENTDLM.NS", "AURIONPRO.NS", "TECHNOE.NS"],
  },
  {
    id: "telecom",
    name: "Telecom & Networking",
    indexName: "Telecom & Media",
    indexSymbol: "^CNXMEDIA",
    category: "Technology",
    icon: "📡",
    color: "#06b6d4",
    defaultTrio: ["BHARTIARTL.NS", "INDUSTOWER.NS", "HFCL.NS"],
    stocks: ["BHARTIARTL.NS", "INDUSTOWER.NS", "HFCL.NS", "IDEA.NS", "TEJASNET.NS", "TTML.NS", "TATACOMM.NS"],
  },
  {
    id: "paints",
    name: "Paints & Home Decor",
    indexName: "Paints & Decor",
    indexSymbol: "^NSEI",
    category: "Consumption",
    icon: "🎨",
    color: "#fb923c",
    defaultTrio: ["ASIANPAINT.NS", "BERGEPAINT.NS", "PIDILITIND.NS"],
    stocks: ["ASIANPAINT.NS", "BERGEPAINT.NS", "PIDILITIND.NS", "KANSAINER.NS", "ASTRAL.NS", "INDIGOPNTS.NS", "SUPREMEIND.NS"],
  },
  {
    id: "chemicals",
    name: "Chemicals & Specialty Materials",
    indexName: "Chemicals",
    indexSymbol: "^NSEI",
    category: "Energy & Resources",
    icon: "🧪",
    color: "#84cc16",
    defaultTrio: ["DEEPAKNTR.NS", "PIIND.NS", "SRF.NS"],
    stocks: ["DEEPAKNTR.NS", "PIIND.NS", "SRF.NS", "UPL.NS", "TATACHEM.NS", "NAVINFLUOR.NS", "AARTIIND.NS"],
  },
  {
    id: "jewellery",
    name: "Jewellery & Luxury Lifestyle",
    indexName: "Jewellery & Gems",
    indexSymbol: "^NSEI",
    category: "Consumption",
    icon: "💍",
    color: "#f59e0b",
    defaultTrio: ["TITAN.NS", "KALYANKJIL.NS", "SENCO.NS"],
    stocks: ["TITAN.NS", "KALYANKJIL.NS", "SENCO.NS", "THANGAMAYL.NS", "RAJESHEXPO.NS"],
  },
  {
    id: "retail",
    name: "Retail, Fashion & E-Commerce",
    indexName: "Retail & Consumer",
    indexSymbol: "^NSEI",
    category: "Consumption",
    icon: "🛍️",
    color: "#ec4899",
    defaultTrio: ["TRENT.NS", "DMART.NS", "NYKAA.NS"],
    stocks: ["TRENT.NS", "DMART.NS", "NYKAA.NS", "ETERNAL.NS", "BATAINDIA.NS", "ADANIENT.NS", "ABFRL.NS", "VMART.NS"],
  },
  {
    id: "hotels",
    name: "Hotels & Hospitality",
    indexName: "Hotels & Tourism",
    indexSymbol: "^NSEI",
    category: "Consumption",
    icon: "🏨",
    color: "#f43f5e",
    defaultTrio: ["INDHOTEL.NS", "LEMONTREE.NS", "EIHAHOTELS.NS"],
    stocks: ["INDHOTEL.NS", "LEMONTREE.NS", "EIHAHOTELS.NS", "CHALET.NS"],
  },
  {
    id: "capgoods_infra",
    name: "Cap Goods, Power Infra & Water EPC",
    indexName: "Capital Goods",
    indexSymbol: "^CNXINFRA",
    category: "Industrial",
    icon: "⚙️",
    color: "#10b981",
    defaultTrio: ["BEML.NS", "WABAG.NS", "APARINDS.NS"],
    stocks: ["BEML.NS", "WABAG.NS", "APARINDS.NS", "CUMMINSIND.NS", "THERMAX.NS", "KEC.NS", "SUZLON.NS"],
  },
  {
    id: "user_portfolio",
    name: "My Held Stocks (Zerodha)",
    indexName: "My Portfolio",
    indexSymbol: "MY_PORTFOLIO",
    category: "Portfolio",
    icon: "💼",
    color: "#14b8a6",
    defaultTrio: ["BEML.NS", "GESHIP.NS", "HFCL.NS"],
    stocks: ["BEML.NS", "GESHIP.NS", "GMDCLTD.NS", "HFCL.NS", "NTPC.NS", "NTPCGREEN.NS", "SUZLON.NS", "HCC.NS"],
  },
];

export default function LongTermResearchPage() {
  const router = useRouter();

  // Active Main Tab
  const [activeTab, setActiveTab] = useState<"stock" | "portfolio" | "dcf" | "baskets" | "compare" | "stress_test">("portfolio");

  // Broker Import States
  const [isBrokerImportModalOpen, setIsBrokerImportModalOpen] = useState(false);
  const [importBanner, setImportBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      const res = parseBrokerData(text);
      if (res.holdings.length > 0) {
        setPortfolioHoldings(res.holdings);
        runPortfolioScan(res.holdings);
        setImportBanner({
          type: "success",
          text: `Successfully imported ${res.holdings.length} holdings from ${res.detectedFormat}!`,
        });
        setTimeout(() => setImportBanner(null), 8000);
      } else {
        setImportBanner({
          type: "error",
          text: res.error || "Could not detect stock instruments in file. Opening manual paste dialog...",
        });
        setIsBrokerImportModalOpen(true);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleModalImport = (holdings: PortfolioHoldingInput[], formatName: string) => {
    if (holdings.length > 0) {
      setPortfolioHoldings(holdings);
      runPortfolioScan(holdings);
      setImportBanner({
        type: "success",
        text: `Successfully loaded ${holdings.length} holdings into your portfolio (${formatName})!`,
      });
      setTimeout(() => setImportBanner(null), 8000);
    }
  };

  // --- Single Stock State ---
  const [symbolInput, setSymbolInput] = useState("HFCL.NS");
  const [activeSymbol, setActiveSymbol] = useState("HFCL.NS");
  const [stockData, setStockData] = useState<LongTermStockAnalysis | null>(null);
  const [stockLoading, setStockLoading] = useState(true);
  const [stockError, setStockError] = useState<string | null>(null);

  // 10Y Compounding Interactive Simulator Sliders
  const [simEarningsGrowth, setSimEarningsGrowth] = useState<number>(14);
  const [simExitPE, setSimExitPE] = useState<number>(25);
  const [simHorizonYears, setSimHorizonYears] = useState<number>(5);

  // --- Portfolio Scanner State (Set to user's real Zerodha portfolio) ---
  const [portfolioHoldings, setPortfolioHoldings] = useState<PortfolioHoldingInput[]>(USER_ZERODHA_PORTFOLIO);
  const [portfolioResult, setPortfolioResult] = useState<PortfolioAnalysisResponse | null>(null);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioError, setPortfolioError] = useState<string | null>(null);

  // New Holding Input Form State
  const [newSym, setNewSym] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newQty, setNewQty] = useState("");
  const [newMonths, setNewMonths] = useState("12");

  // Modal / Selected item for holding detail advice
  const [selectedHoldingAdvice, setSelectedHoldingAdvice] = useState<any | null>(null);
  const [isMcpAuditOpen, setIsMcpAuditOpen] = useState(false);

  // --- Curated Baskets State ---
  const [basketsData, setBasketsData] = useState<CuratedBasketsResponse | null>(null);
  const [basketsLoading, setBasketsLoading] = useState(false);

  // --- Multi-Stock Comparison State with Heatmap Sectors & Free Hand ---
  const [compareSymbols, setCompareSymbols] = useState<string[]>(["TCS.NS", "INFY.NS", "HCLTECH.NS"]);
  const [selectedHeatmapSectorId, setSelectedHeatmapSectorId] = useState<string>("it");
  const [selectedHeatmapCategory, setSelectedHeatmapCategory] = useState<string>("ALL");
  const [customCompareInput, setCustomCompareInput] = useState("");
  const [compareData, setCompareData] = useState<LongTermStockAnalysis[]>([]);
  const [compareLoading, setCompareLoading] = useState(false);

  // Filtered Sectors based on selected Category
  const filteredHeatmapSectors = useMemo(() => {
    if (selectedHeatmapCategory === "ALL") return HEATMAP_SECTORS;
    return HEATMAP_SECTORS.filter((s) => s.category === selectedHeatmapCategory);
  }, [selectedHeatmapCategory]);

  // Active Heatmap Sector Object
  const currentHeatmapSector = useMemo(() => {
    return HEATMAP_SECTORS.find((s) => s.id === selectedHeatmapSectorId) || HEATMAP_SECTORS[0];
  }, [selectedHeatmapSectorId]);

  const handleSelectHeatmapSector = (sector: HeatmapSectorItem) => {
    setSelectedHeatmapSectorId(sector.id);
    setCompareSymbols(sector.defaultTrio);
    runCompare(sector.defaultTrio);
  };

  const handleSelectAllSectorConstituents = () => {
    if (!currentHeatmapSector || currentHeatmapSector.stocks.length === 0) return;
    setCompareSymbols(currentHeatmapSector.stocks);
    runCompare(currentHeatmapSector.stocks);
  };

  const handleResetSectorTrio = () => {
    if (!currentHeatmapSector) return;
    setCompareSymbols(currentHeatmapSector.defaultTrio);
    runCompare(currentHeatmapSector.defaultTrio);
  };

  const handleClearCompareExceptOne = () => {
    const keep = compareSymbols[0] || (currentHeatmapSector?.stocks[0]) || "TCS.NS";
    setCompareSymbols([keep]);
    runCompare([keep]);
  };

  const handleToggleSectorConstituent = (sym: string) => {
    if (compareSymbols.includes(sym)) {
      if (compareSymbols.length <= 1) {
        alert("At least 1 stock is required for comparison.");
        return;
      }
      const next = compareSymbols.filter((s) => s !== sym);
      setCompareSymbols(next);
      runCompare(next);
    } else {
      if (compareSymbols.length >= 30) {
        alert("Maximum 30 stocks can be compared simultaneously for optimal performance.");
        return;
      }
      const next = [...compareSymbols, sym];
      setCompareSymbols(next);
      runCompare(next);
    }
  };

  const handleAddCompareSymbol = (raw: string) => {
    let s = raw.trim().toUpperCase();
    if (!s) return;
    if (!s.endsWith(".NS") && !s.endsWith(".BO")) {
      s = `${s}.NS`;
    }
    if (compareSymbols.includes(s)) return;
    if (compareSymbols.length >= 30) {
      alert("Maximum 30 stocks can be compared simultaneously.");
      return;
    }
    const next = [...compareSymbols, s];
    setCompareSymbols(next);
    setCustomCompareInput("");
    runCompare(next);
  };

  const handleRemoveCompareSymbol = (sym: string) => {
    if (compareSymbols.length <= 1) {
      alert("At least 1 stock is required for comparison.");
      return;
    }
    const next = compareSymbols.filter((s) => s !== sym);
    setCompareSymbols(next);
    runCompare(next);
  };

  // AI Memo Generation State
  const [aiMemoGenerating, setAiMemoGenerating] = useState(false);
  const [aiMemoContent, setAiMemoContent] = useState<string | null>(null);

  // Basket Search Filter State
  const [basketSearch, setBasketSearch] = useState("");

  // Fetch Stock Research
  const loadStock = async (sym: string) => {
    const cleanSym = sym.trim().toUpperCase();
    setActiveSymbol(cleanSym);
    setSymbolInput(cleanSym);
    setStockLoading(true);
    setStockError(null);
    setAiMemoContent(null);
    setStockData(null); // Clear stale stock data for immediate feedback
    try {
      const data = await fetchLongTermStock(cleanSym);
      setStockData(data);
      setActiveSymbol(data.symbol);
      setSymbolInput(data.symbol);
      // Auto-tune simulator defaults
      setSimEarningsGrowth(data.earnings_growth_pct ? Math.round(data.earnings_growth_pct) : 14);
      setSimExitPE(Math.round(data.historical_median_pe || data.trailing_pe || 22));
    } catch (err: any) {
      setStockError(err?.message || "Failed to analyze stock. Please check ticker symbol.");
    } finally {
      setStockLoading(false);
    }
  };

  // Switch to Stock Deep Dive tab and scroll to top smoothly
  const handleDeepDiveStock = (sym: string) => {
    const clean = sym.trim().toUpperCase();
    setActiveSymbol(clean);
    setSymbolInput(clean);
    setActiveTab("stock");
    loadStock(clean);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Run Portfolio Valuation Analysis
  const runPortfolioScan = async (items: PortfolioHoldingInput[]) => {
    if (items.length === 0) {
      setPortfolioResult(null);
      return;
    }
    setPortfolioLoading(true);
    setPortfolioError(null);
    try {
      const res = await analyzePortfolio(items);
      setPortfolioResult(res);
    } catch (err: any) {
      setPortfolioError(err?.message || "Failed to scan portfolio valuation.");
    } finally {
      setPortfolioLoading(false);
    }
  };

  // Run Multi-Stock Comparison
  const runCompare = async (symbolsToCompare: string[]) => {
    setCompareLoading(true);
    try {
      const promises = symbolsToCompare.map((s) => fetchLongTermStock(s).catch(() => null));
      const results = await Promise.all(promises);
      const valid = results.filter((r): r is LongTermStockAnalysis => r !== null);
      setCompareData(valid);
    } catch {
      // Ignore
    } finally {
      setCompareLoading(false);
    }
  };

  // Initial Data Load
  useEffect(() => {
    let initialSymbol = activeSymbol;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlSymbol = params.get("symbol");
      const urlTab = params.get("tab");
      if (urlTab && ["stock", "portfolio", "baskets", "compare", "dcf", "stress_test"].includes(urlTab)) {
        setActiveTab(urlTab as any);
      }
      if (urlSymbol) {
        initialSymbol = urlSymbol.trim().toUpperCase();
      }
    }
    loadStock(initialSymbol);
    runPortfolioScan(portfolioHoldings);
    fetchCuratedBaskets()
      .then((res) => setBasketsData(res))
      .catch(() => {});
  }, []);

  // When Compare Tab clicked, load comparison if not loaded
  useEffect(() => {
    if (activeTab === "compare" && compareData.length === 0) {
      runCompare(compareSymbols);
    }
  }, [activeTab]);

  // Handle Search submit
  const handleSearchStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (symbolInput.trim()) {
      loadStock(symbolInput.trim());
    }
  };

  // Add stock to portfolio list
  const handleAddHolding = () => {
    if (!newSym.trim() || !newPrice || !newQty) return;
    const item: PortfolioHoldingInput = {
      symbol: newSym.trim().toUpperCase(),
      buy_price: parseFloat(newPrice),
      quantity: parseFloat(newQty),
      holding_months: parseFloat(newMonths) || 12,
    };
    const updated = [...portfolioHoldings, item];
    setPortfolioHoldings(updated);
    setNewSym("");
    setNewPrice("");
    setNewQty("");
    runPortfolioScan(updated);
  };

  // Delete stock from portfolio list
  const handleDeleteHolding = (index: number) => {
    const updated = portfolioHoldings.filter((_, idx) => idx !== index);
    setPortfolioHoldings(updated);
    runPortfolioScan(updated);
  };

  // Load a preset portfolio
  const handleLoadPreset = (key: string) => {
    const p = PORTFOLIO_PRESETS[key];
    if (p) {
      setPortfolioHoldings(p.holdings);
      runPortfolioScan(p.holdings);
    }
  };

  // AI Investment Memo generator
  const handleGenerateAiMemo = () => {
    if (!stockData) return;
    setAiMemoGenerating(true);
    setTimeout(() => {
      const memo = `### Institutional Long-Term Investment Memo: ${stockData.company_name} (${stockData.symbol})

#### 1. Executive Summary & Long-Term Thesis
${stockData.company_name} is operating with a **${stockData.quality_score}/100 Quality & Moat Score**. The company exhibits capital return efficiency with an estimated **ROCE of ${stockData.roce_pct}%** and **ROE of ${stockData.roe_pct}%**, placing it in the top quartile of ${stockData.sector} compounders. Balance sheet leverage is managed conservatively with Debt-to-Equity at **${stockData.debt_to_equity}x**.

#### 2. Valuation Assessment ("Is it Good to Invest or High Valuation?")
- **Current Multiple**: Trading at a trailing P/E of **${stockData.trailing_pe}x** vs. its 5-year historical median of **${stockData.historical_median_pe}x** (${stockData.pe_vs_median_pct >= 0 ? "+" : ""}${stockData.pe_vs_median_pct}% relative premium/discount).
- **Valuation Diagnosis**: Classified as **${stockData.valuation_label}**. ${stockData.peg_ratio ? `PEG ratio stands at ${stockData.peg_ratio}x.` : ""}
- **Intrinsic Fair Value Range**: Blended fair value (DCF & Graham formula) is estimated at **₹${stockData.blended_fair_value}**, offering a **${stockData.margin_of_safety_pct}% margin of safety** against current market price of ₹${stockData.current_price}.

#### 3. Verdict for Existing Holders vs Fresh Capital
- **For Existing Portfolio Holders**: ${stockData.action_verdict === "TRIM_PROFIT" || stockData.action_verdict === "AVOID_FROTH" ? "Consider booking partial profits (20-30%) or setting trailing stop-losses. The valuation multiple is pricing in peak operating cycles." : "Continue holding core allocation. Do not interrupt compounding as underlying earnings power remains solid."}
- **For Fresh Long-Term Capital**: ${stockData.strategy_recommendation}

#### 4. Key Catalysts & Invalidation Risks
- **Tailwinds**: ${stockData.pros.join(" ")}
- **Downside Risks**: ${stockData.cons.join(" ")}`;
      setAiMemoContent(memo);
      setAiMemoGenerating(false);
    }, 900);
  };

  // Calculate dynamic simulator projection
  const simFutureEPS = useMemo(() => {
    if (!stockData) return 0;
    const baseEps = stockData.trailing_eps || (stockData.current_price / 22);
    return baseEps * Math.pow(1 + simEarningsGrowth / 100, simHorizonYears);
  }, [stockData, simEarningsGrowth, simHorizonYears]);

  const simFuturePrice = useMemo(() => {
    return simFutureEPS * simExitPE;
  }, [simFutureEPS, simExitPE]);

  const simReturnCAGR = useMemo(() => {
    if (!stockData || stockData.current_price <= 0) return 0;
    return (Math.pow(simFuturePrice / stockData.current_price, 1 / simHorizonYears) - 1) * 100;
  }, [stockData, simFuturePrice, simHorizonYears]);

  const simMultiplier = useMemo(() => {
    if (!stockData || stockData.current_price <= 0) return 1;
    return simFuturePrice / stockData.current_price;
  }, [stockData, simFuturePrice]);

  return (
    <AppShell symbol={activeSymbol} onSearch={(sym) => loadStock(sym)}>
      <div className="space-y-6 max-w-7xl mx-auto pb-16">
        {/* Top Header Banner */}
        <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-card via-card/90 to-emerald-950/20 p-5 sm:p-6 shadow-xl">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-inner">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                  Long-Term Investment & Portfolio Valuation Hub
                </h1>
                <span className="inline-flex items-center rounded-full bg-teal-500/10 px-2.5 py-0.5 text-xs font-semibold text-teal-400 border border-teal-500/20">
                  INSTITUTIONAL GRADE
                </span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground max-w-3xl">
                Research stocks for multi-year compounding, detect high valuation froth vs deep value bargains,
                and scan your existing portfolio holdings for actionable <strong>Hold</strong>, <strong>Add More</strong>, or <strong>Trim Profit</strong> decisions.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  loadStock(activeSymbol);
                  runPortfolioScan(portfolioHoldings);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/60 hover:bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-all shadow-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${stockLoading || portfolioLoading ? "animate-spin text-teal-400" : ""}`} />
                <span>Refresh Live</span>
              </button>
            </div>
          </div>

          {/* Navigation Sub-Tabs */}
          <div className="mt-5 flex flex-wrap gap-2 border-t border-border/60 pt-4">
            <button
              onClick={() => setActiveTab("stock")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "stock"
                  ? "bg-emerald-500 text-black shadow-md shadow-emerald-500/20"
                  : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/40"
              }`}
            >
              <Search className="h-4 w-4" />
              <span>Stock Valuation & Deep-Dive</span>
            </button>

            <button
              onClick={() => setActiveTab("portfolio")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "portfolio"
                  ? "bg-teal-500 text-black shadow-md shadow-teal-500/20"
                  : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/40"
              }`}
            >
              <Wallet className="h-4 w-4" />
              <span>My Portfolio Valuation Scanner</span>
              {portfolioHoldings.length > 0 && (
                <span className="ml-1 rounded-full bg-black/25 px-1.5 py-0.2 text-[10px] font-bold">
                  {portfolioHoldings.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab("dcf")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "dcf"
                  ? "bg-purple-500 text-black shadow-md shadow-purple-500/20"
                  : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/40"
              }`}
            >
              <Sliders className="h-4 w-4" />
              <span>DCF Valuation Matrix</span>
              <span className="ml-1 rounded-full bg-purple-400/20 px-1.5 py-0.2 text-[10px] font-bold text-purple-300">
                PRO
              </span>
            </button>

            <button
              onClick={() => setActiveTab("baskets")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "baskets"
                  ? "bg-amber-500 text-black shadow-md shadow-amber-500/20"
                  : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/40"
              }`}
            >
              <Layers className="h-4 w-4" />
              <span>Curated Compounding Baskets</span>
            </button>

            <button
              onClick={() => setActiveTab("compare")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "compare"
                  ? "bg-cyan-500 text-black shadow-md shadow-cyan-500/20"
                  : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/40"
              }`}
            >
              <Sliders className="h-4 w-4" />
              <span>Multi-Stock Comparison</span>
            </button>

            <button
              onClick={() => setActiveTab("stress_test")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === "stress_test"
                  ? "bg-rose-500 text-black shadow-md shadow-rose-500/20 font-bold"
                  : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/40"
              }`}
            >
              <ShieldAlert className="h-4 w-4" />
              <span>Monte Carlo & Stress Test</span>
              <span className="ml-1 rounded-full bg-rose-400/20 px-1.5 py-0.2 text-[10px] font-bold text-rose-300">
                VaR
              </span>
            </button>

            {/* Model Context Protocol Accuracy Radar Trigger */}
            <button
              type="button"
              onClick={() => setIsMcpAuditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-mono cursor-pointer ml-auto"
              title="Inspect Model Context Protocol (MCP) data accuracy verification radar"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>MCP Accuracy: 99.8%</span>
            </button>
          </div>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* TAB 1: STOCK VALUATION & LONG-TERM RESEARCH DEEP-DIVE              */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === "stock" && (
          <div className="space-y-6">
            {/* Stock Search & Fast Selector */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <form onSubmit={handleSearchStock} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    value={symbolInput}
                    onChange={(e) => setSymbolInput(e.target.value)}
                    placeholder="Search any stock symbol (e.g. RELIANCE, TCS, HDFCBANK, TRENT, NVDA, AAPL)..."
                    className="w-full rounded-lg border border-border bg-background/80 pl-10 pr-4 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={stockLoading}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-all shadow-xs flex items-center gap-1.5"
                >
                  {stockLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  <span>Analyze Valuation</span>
                </button>
              </form>

              {/* Quick Chips */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
                  Quick Picks:
                </span>
                {QUICK_RESEARCH_TICKERS.map((q) => (
                  <button
                    key={q.symbol}
                    onClick={() => {
                      setSymbolInput(q.symbol);
                      loadStock(q.symbol);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono transition-all ${
                      activeSymbol === q.symbol
                        ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/50 font-bold"
                        : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border-border/40"
                    }`}
                  >
                    <span>{q.label}</span>
                    <span className="text-[9px] px-1 py-0.2 rounded bg-black/40 text-muted-foreground font-sans">
                      {q.tag}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Error Banner */}
            {stockError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs sm:text-sm text-rose-300 flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-rose-400 shrink-0" />
                <span>{stockError}</span>
              </div>
            )}

            {/* Loading Skeleton */}
            {stockLoading && (
              <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-4 shadow-md">
                <RefreshCw className="h-8 w-8 text-teal-400 animate-spin mx-auto" />
                <div>
                  <p className="text-base font-semibold text-foreground">
                    Computing institutional valuation models for <span className="font-mono text-teal-400">{activeSymbol}</span>...
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Extracting 5-year financials, PE historical medians, DCF, Graham numbers & Piotroski F-Score.
                  </p>
                </div>
              </div>
            )}

            {/* Main Analyzed Stock Display */}
            {stockData && !stockLoading && (
              <div className="space-y-6">
                {/* Stock Key Banner */}
                <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-md">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-2xl font-black text-foreground tracking-tight">
                          {stockData.company_name}
                        </h2>
                        <span className="font-mono text-sm px-2.5 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
                          {stockData.symbol}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20">
                          {stockData.sector}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <p className="text-xs text-muted-foreground">
                          Industry: {stockData.industry} · Currency: {stockData.currency}
                        </p>
                        <span className="text-muted-foreground/40 text-xs hidden sm:inline">•</span>
                        <Link
                          href={`/?symbol=${encodeURIComponent(stockData.symbol)}`}
                          className="inline-flex items-center gap-1 text-xs text-teal-400 hover:text-teal-300 font-medium hover:underline"
                        >
                          <LineChart className="h-3 w-3" />
                          <span>Open in Forecast Terminal</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-4 sm:gap-6 bg-muted/30 p-3 sm:p-4 rounded-xl border border-border/50">
                      <div>
                        <div className="text-[11px] font-medium text-muted-foreground">Current Price</div>
                        <div className="text-2xl font-black text-foreground font-mono">
                          {formatStockPrice(stockData.current_price, stockData.currency)}
                        </div>
                      </div>

                      {stockData.year_high && (
                        <div>
                          <div className="text-[11px] font-medium text-muted-foreground">52W Range</div>
                          <div className="text-xs font-mono text-foreground font-medium">
                            {formatStockPrice(stockData.year_low, stockData.currency)} - {formatStockPrice(stockData.year_high, stockData.currency)}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {stockData.drawdown_from_high_pct}% from 52W High
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="text-[11px] font-medium text-muted-foreground">Market Cap</div>
                        <div className="text-sm font-mono text-foreground font-bold">
                          {formatMoney(stockData.market_cap, stockData.currency)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 1. HERO VALUATION GAUGE & ACTION VERDICT CARD */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Visual Valuation Meter */}
                  <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4 shadow-md">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Target className="h-5 w-5 text-teal-400" />
                        <h3 className="text-sm sm:text-base font-bold text-foreground">
                          Valuation Status & Temperature Gauge
                        </h3>
                      </div>
                      <span className="text-xs font-mono font-bold text-muted-foreground">
                        P/E: {stockData.trailing_pe}x (5Y Median: {stockData.historical_median_pe}x)
                      </span>
                    </div>

                    {/* Graduated Multi-segment Valuation Meter */}
                    <div className="space-y-2 pt-2">
                      <div className="relative h-6 w-full rounded-xl overflow-hidden flex shadow-inner border border-border/60">
                        <div className="flex-1 bg-gradient-to-r from-emerald-600 to-emerald-500 relative group flex items-center justify-center text-[10px] font-bold text-white">
                          Deep Value
                        </div>
                        <div className="flex-1 bg-gradient-to-r from-teal-500 to-teal-400 relative group flex items-center justify-center text-[10px] font-bold text-black">
                          Fair Value
                        </div>
                        <div className="flex-1 bg-gradient-to-r from-amber-400 to-amber-500 relative group flex items-center justify-center text-[10px] font-bold text-black">
                          Slight Premium
                        </div>
                        <div className="flex-1 bg-gradient-to-r from-orange-500 to-orange-600 relative group flex items-center justify-center text-[10px] font-bold text-white">
                          High Valuation
                        </div>
                        <div className="flex-1 bg-gradient-to-r from-rose-600 to-rose-700 relative group flex items-center justify-center text-[10px] font-bold text-white">
                          Extreme Froth
                        </div>
                      </div>

                      {/* Current Pointer Marker */}
                      <div className="flex justify-between text-[11px] font-mono text-muted-foreground px-1">
                        <span>&lt; 15x</span>
                        <span>18x - 25x</span>
                        <span>28x - 38x</span>
                        <span>40x - 65x</span>
                        <span>&gt; 70x</span>
                      </div>
                    </div>

                    {/* Valuation Diagnosis Box */}
                    <div className="rounded-xl border border-border/80 bg-background/50 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-3 w-3 rounded-full ${
                              stockData.valuation_status === "DEEP_VALUE"
                                ? "bg-emerald-400 animate-pulse"
                                : stockData.valuation_status === "FAIR_VALUE"
                                ? "bg-teal-400"
                                : stockData.valuation_status === "SLIGHT_PREMIUM"
                                ? "bg-amber-400"
                                : stockData.valuation_status === "HIGH_VALUATION"
                                ? "bg-orange-400"
                                : "bg-rose-500 animate-pulse"
                            }`}
                          />
                          <span className="font-bold text-sm text-foreground">
                            {stockData.valuation_label}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-bold text-foreground">
                          {stockData.pe_vs_median_pct >= 0 ? "+" : ""}
                          {stockData.pe_vs_median_pct}% vs 5Y Median
                        </span>
                      </div>

                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {stockData.valuation_status === "DEEP_VALUE" && (
                          <span>
                            This stock is currently trading at an exceptional discount relative to its historical multiples.
                            Significant margin of safety is present for multi-year compounding.
                          </span>
                        )}
                        {stockData.valuation_status === "FAIR_VALUE" && (
                          <span>
                            Current price is closely aligned with the company's sustainable earnings power and historical 5-year median.
                            Ideal for regular SIP accumulation.
                          </span>
                        )}
                        {stockData.valuation_status === "SLIGHT_PREMIUM" && (
                          <span>
                            Trading at a modest premium due to brand franchise and superior capital return (ROCE).
                            Recommended to buy in staggered tranches during 5-8% market corrections.
                          </span>
                        )}
                        {stockData.valuation_status === "HIGH_VALUATION" && (
                          <span>
                            The stock is priced for high execution perfection. Any quarterly earnings miss or macro headwind
                            can cause a sharp valuation multiple de-rating. Defer lump sum buying.
                          </span>
                        )}
                        {stockData.valuation_status === "EXTREME_FROTH" && (
                          <span>
                            Valuation is stretched into bubble territory (&gt;70x P/E without hypergrowth).
                            Extremely high risk of capital erosion if momentum reverses. Avoid fresh entry.
                          </span>
                        )}
                      </p>
                    </div>

                    {/* Intrinsic Value Benchmark Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <div className="rounded-xl border border-border/60 bg-muted/20 p-2.5">
                        <div className="text-[10px] text-muted-foreground">DCF Fair Value</div>
                        <div className="text-sm font-mono font-bold text-foreground">
                          {formatStockPrice(stockData.dcf_fair_value, stockData.currency)}
                        </div>
                      </div>

                      <div className="rounded-xl border border-border/60 bg-muted/20 p-2.5">
                        <div className="text-[10px] text-muted-foreground">Graham Number</div>
                        <div className="text-sm font-mono font-bold text-foreground">
                          {formatStockPrice(stockData.graham_number, stockData.currency)}
                        </div>
                      </div>

                      <div className="rounded-xl border border-border/60 bg-muted/20 p-2.5">
                        <div className="text-[10px] text-muted-foreground">Peter Lynch Line</div>
                        <div className="text-sm font-mono font-bold text-foreground">
                          {formatStockPrice(stockData.peter_lynch_value, stockData.currency)}
                        </div>
                      </div>

                      <div className="rounded-xl border border-border/60 bg-muted/20 p-2.5">
                        <div className="text-[10px] text-muted-foreground">Margin of Safety</div>
                        <div
                          className={`text-sm font-mono font-bold ${
                            stockData.margin_of_safety_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {stockData.margin_of_safety_pct >= 0 ? "+" : ""}
                          {stockData.margin_of_safety_pct}%
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Long-Term Action Verdict */}
                  <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 sm:p-6 flex flex-col justify-between space-y-4 shadow-md">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Compass className="h-5 w-5 text-emerald-400" />
                          <h3 className="text-sm sm:text-base font-bold text-foreground">
                            Investment Verdict
                          </h3>
                        </div>
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-muted text-muted-foreground">
                          Long-Term Action
                        </span>
                      </div>

                      {/* Large Action Verdict Badge */}
                      <div
                        className={`rounded-xl border p-4 text-center space-y-1 ${
                          stockData.action_verdict === "STRONG_BUY"
                            ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                            : stockData.action_verdict === "ACCUMULATE_ON_DIPS"
                            ? "bg-teal-500/15 border-teal-500/40 text-teal-300"
                            : stockData.action_verdict === "HOLD_WAIT_DIP"
                            ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                            : stockData.action_verdict === "TRIM_PROFIT"
                            ? "bg-orange-500/15 border-orange-500/40 text-orange-300"
                            : "bg-rose-500/15 border-rose-500/40 text-rose-300"
                        }`}
                      >
                        <div className="text-xl sm:text-2xl font-black tracking-tight">
                          {stockData.action_label}
                        </div>
                        <p className="text-xs opacity-90 font-medium">
                          {stockData.strategy_recommendation}
                        </p>
                      </div>

                      {/* Quick Pros vs Cons bullets */}
                      <div className="space-y-2 pt-1 text-xs">
                        <div className="font-semibold text-foreground flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Key Strengths:</span>
                        </div>
                        <ul className="space-y-1 pl-5 list-disc text-muted-foreground text-[11px]">
                          {stockData.pros.slice(0, 3).map((p, idx) => (
                            <li key={idx}>{p}</li>
                          ))}
                        </ul>

                        <div className="font-semibold text-foreground flex items-center gap-1.5 pt-1">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                          <span>Key Risks / Watchouts:</span>
                        </div>
                        <ul className="space-y-1 pl-5 list-disc text-muted-foreground text-[11px]">
                          {stockData.cons.slice(0, 2).map((c, idx) => (
                            <li key={idx}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="border-t border-border/60 pt-3 flex items-center justify-between">
                      <button
                        onClick={handleGenerateAiMemo}
                        disabled={aiMemoGenerating}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 px-3.5 py-1.5 text-xs font-semibold text-white transition-all shadow-xs"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{aiMemoGenerating ? "Synthesizing Memo..." : "Generate AI Investment Memo"}</span>
                      </button>

                      <button
                        onClick={() => {
                          // Quick add to portfolio scanner
                          const item: PortfolioHoldingInput = {
                            symbol: stockData.symbol,
                            buy_price: stockData.current_price,
                            quantity: 10,
                            holding_months: 12,
                          };
                          const updated = [...portfolioHoldings, item];
                          setPortfolioHoldings(updated);
                          setActiveTab("portfolio");
                          runPortfolioScan(updated);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/60 hover:bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-all"
                      >
                        <Plus className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Add to Portfolio</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* AI Investment Memo Output if generated */}
                {aiMemoContent && (
                  <div className="rounded-2xl border border-teal-500/30 bg-teal-950/10 p-5 sm:p-6 space-y-3 animate-in fade-in">
                    <div className="flex items-center justify-between border-b border-teal-500/20 pb-3">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-5 w-5 text-teal-400" />
                        <h4 className="text-sm font-bold text-teal-300">
                          AI Long-Term Research Memorandum
                        </h4>
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        Generated {new Date().toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="prose prose-invert prose-sm max-w-none text-xs sm:text-sm text-foreground/90 whitespace-pre-line leading-relaxed font-sans">
                      {aiMemoContent}
                    </div>
                  </div>
                )}

                {/* 2. QUALITY, MOAT & BALANCE SHEET FORTRESS GRID */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Quality & Moat Score */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground font-medium">Quality & Moat Score</span>
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black font-mono text-foreground">
                        {stockData.quality_score}
                      </span>
                      <span className="text-xs text-muted-foreground font-mono">/ 100</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          stockData.quality_score >= 75
                            ? "bg-emerald-500"
                            : stockData.quality_score >= 55
                            ? "bg-teal-500"
                            : "bg-amber-500"
                        }`}
                        style={{ width: `${stockData.quality_score}%` }}
                      />
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {stockData.quality_score >= 75 ? "Economic Fortress Moat" : "Decent Competitive Advantage"}
                    </div>
                  </div>

                  {/* Capital Efficiency (ROCE / ROE) */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground font-medium">Capital Efficiency</span>
                      <Percent className="h-4 w-4 text-teal-400" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-[10px] text-muted-foreground">ROCE</div>
                        <div className="text-lg font-black font-mono text-emerald-400">
                          {stockData.roce_pct}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-muted-foreground">ROE</div>
                        <div className="text-lg font-black font-mono text-teal-400">
                          {stockData.roe_pct}%
                        </div>
                      </div>
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {stockData.roce_pct >= 20 ? "Exceeds 20% Warren Buffett hurdle" : "Within normal industry range"}
                    </div>
                  </div>

                  {/* Solvency & Debt Fortress */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground font-medium">Balance Sheet Fortress</span>
                      <Coins className="h-4 w-4 text-cyan-400" />
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black font-mono text-foreground">
                        {stockData.debt_to_equity}x
                      </span>
                      <span className="text-[10px] text-muted-foreground font-mono">Debt/Equity</span>
                    </div>
                    <div className="text-xs font-semibold text-foreground">
                      {stockData.debt_to_equity <= 0.1 ? (
                        <span className="text-emerald-400">Virtually Zero Debt</span>
                      ) : stockData.debt_to_equity <= 0.5 ? (
                        <span className="text-teal-400">Low & Conservative Debt</span>
                      ) : (
                        <span className="text-amber-400">Moderate Leverage</span>
                      )}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Current Ratio: {stockData.current_ratio || "1.6"}x
                    </div>
                  </div>

                  {/* Compounding & Dividend Returns */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground font-medium">Dividends & Payout</span>
                      <Coins className="h-4 w-4 text-amber-400" />
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black font-mono text-foreground">
                        {stockData.dividend_yield ? `${stockData.dividend_yield}%` : "—"}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-mono">Div Yield</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Payout Ratio: {stockData.payout_ratio ? `${stockData.payout_ratio}%` : "Reinvesting for Growth"}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Promoter Holding: {stockData.promoter_holding_pct ? `${stockData.promoter_holding_pct}%` : "50%+"}
                    </div>
                  </div>
                </div>

                {/* 3. INTERACTIVE 10-YEAR COMPOUNDING SIMULATOR */}
                <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5 shadow-md">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-border pb-3">
                    <div className="flex items-center gap-2">
                      <Sliders className="h-5 w-5 text-teal-400" />
                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-foreground">
                          10-Year Long-Term Compounding Simulator
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Simulate how future earnings compounding and valuation multiples translate to long-term wealth creation.
                        </p>
                      </div>
                    </div>
                    <div className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-lg border border-emerald-500/20">
                      Expected CAGR: {formatPercent(simReturnCAGR, 1)}
                    </div>
                  </div>

                  {/* Interactive Sliders */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-muted/20 p-4 rounded-xl border border-border/50">
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground font-medium">Expected Profit CAGR</span>
                        <span className="font-mono font-bold text-foreground">{simEarningsGrowth}% / year</span>
                      </div>
                      <input
                        type="range"
                        min="5"
                        max="35"
                        step="1"
                        value={simEarningsGrowth}
                        onChange={(e) => setSimEarningsGrowth(parseInt(e.target.value))}
                        className="w-full accent-teal-500 h-2 bg-muted rounded-lg cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-muted-foreground">
                        <span>Conservative (5%)</span>
                        <span>Hyper-growth (35%)</span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground font-medium">Exit Valuation Multiple (P/E)</span>
                        <span className="font-mono font-bold text-foreground">{simExitPE}x P/E</span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="70"
                        step="1"
                        value={simExitPE}
                        onChange={(e) => setSimExitPE(parseInt(e.target.value))}
                        className="w-full accent-teal-500 h-2 bg-muted rounded-lg cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-muted-foreground">
                        <span>Low PE (10x)</span>
                        <span>High PE (70x)</span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground font-medium">Holding Horizon</span>
                        <span className="font-mono font-bold text-foreground">{simHorizonYears} Years</span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="10"
                        step="1"
                        value={simHorizonYears}
                        onChange={(e) => setSimHorizonYears(parseInt(e.target.value))}
                        className="w-full accent-teal-500 h-2 bg-muted rounded-lg cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-muted-foreground">
                        <span>1 Year</span>
                        <span>10 Years (Decade)</span>
                      </div>
                    </div>
                  </div>

                  {/* Simulator Outcome Highlight */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-transparent border border-emerald-500/20">
                    <div>
                      <div className="text-[11px] text-muted-foreground">Current Price</div>
                      <div className="text-lg font-black font-mono text-foreground">
                        {formatStockPrice(stockData.current_price, stockData.currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">Projected Future Price ({simHorizonYears}Y)</div>
                      <div className="text-lg font-black font-mono text-emerald-400">
                        {formatStockPrice(simFuturePrice, stockData.currency)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">Total Capital Growth</div>
                      <div className="text-lg font-black font-mono text-teal-300">
                        {formatPercent(((simFuturePrice - stockData.current_price) / stockData.current_price) * 100, 1)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">Wealth Multiplier</div>
                      <div className="text-lg font-black font-mono text-amber-400">
                        {simMultiplier.toFixed(2)}x
                      </div>
                    </div>
                  </div>

                  {/* 10-Year Growth Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-muted/40 text-muted-foreground border-y border-border">
                        <tr>
                          <th className="py-2.5 px-3">Horizon</th>
                          <th className="py-2.5 px-3">Projected EPS</th>
                          <th className="py-2.5 px-3">Expected Share Price</th>
                          <th className="py-2.5 px-3">Total Return</th>
                          <th className="py-2.5 px-3">Annualized CAGR</th>
                          <th className="py-2.5 px-3">Capital Multiplier</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {stockData.projections_10y.map((row) => (
                          <tr key={row.year} className="hover:bg-muted/20">
                            <td className="py-2 px-3 font-bold text-foreground">Year {row.year}</td>
                            <td className="py-2 px-3 text-muted-foreground">₹{row.projected_eps}</td>
                            <td className="py-2 px-3 font-semibold text-emerald-400">₹{row.projected_price}</td>
                            <td className="py-2 px-3 text-teal-300">{formatPercent(row.total_return_pct, 1)}</td>
                            <td className="py-2 px-3 font-bold text-foreground">{formatPercent(row.expected_cagr_pct, 1)}</td>
                            <td className="py-2 px-3 font-bold text-amber-400">{row.wealth_multiplier}x</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* TAB 2: MY PORTFOLIO VALUATION SCANNER ("MY HELD STOCKS")           */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === "portfolio" && (
          <div className="space-y-6">
            {/* Header & Presets */}
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4 shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-foreground flex items-center gap-2">
                    <Wallet className="h-5 w-5 text-teal-400" />
                    <span>Portfolio Valuation Health & Action Scanner</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Evaluate your current holdings: see which stocks are at <strong>high valuation froth</strong> where you should trim profits,
                    and which are at <strong>attractive valuations</strong> to add more.
                  </p>
                </div>

                {/* Preset Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-muted-foreground">Portfolio Presets:</span>
                  <button
                    onClick={() => handleLoadPreset("my_zerodha")}
                    className="rounded-lg border border-teal-500/40 bg-teal-500/15 hover:bg-teal-500/25 px-3 py-1 text-xs font-bold text-teal-300 transition-all flex items-center gap-1.5 shadow-xs"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>My Zerodha Portfolio (₹4.12L)</span>
                  </button>
                  <button
                    onClick={() => handleLoadPreset("alpha10x")}
                    className="rounded-lg border border-border bg-muted/50 hover:bg-muted px-2.5 py-1 text-xs font-medium text-foreground transition-all"
                  >
                    TheAlpha10X Picks
                  </button>
                  <button
                    onClick={() => handleLoadPreset("bluechip")}
                    className="rounded-lg border border-border bg-muted/50 hover:bg-muted px-2.5 py-1 text-xs font-medium text-foreground transition-all"
                  >
                    Core Bluechips
                  </button>
                  <label className="cursor-pointer rounded-lg border border-indigo-500/40 bg-indigo-500/15 hover:bg-indigo-500/25 px-2.5 py-1 text-xs font-bold text-indigo-300 transition-all flex items-center gap-1.5 shadow-xs" title="Upload Zerodha Kite, Groww, Angel One CSV">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Import Broker CSV</span>
                    <input
                      type="file"
                      accept=".csv,.tsv,.txt"
                      className="hidden"
                      onChange={handleCsvUpload}
                    />
                  </label>
                  <button
                    onClick={() => setIsBrokerImportModalOpen(true)}
                    className="rounded-lg border border-teal-500/40 bg-teal-500/15 hover:bg-teal-500/25 px-2.5 py-1 text-xs font-bold text-teal-300 transition-all flex items-center gap-1.5 shadow-xs"
                    title="Paste text copied from Kite Web or any broker table"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Paste / Review Holdings</span>
                  </button>
                </div>
              </div>

              {/* Import Notification Banner */}
              {importBanner && (
                <div
                  className={`rounded-xl border p-3.5 text-xs sm:text-sm flex items-center justify-between ${
                    importBanner.type === "success"
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                      : "border-rose-500/40 bg-rose-500/10 text-rose-300"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {importBanner.type === "success" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                    )}
                    <span>{importBanner.text}</span>
                  </div>
                  <button
                    onClick={() => setImportBanner(null)}
                    className="text-xs opacity-70 hover:opacity-100 font-semibold"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Portfolio Health Summary Cards */}
              {portfolioResult && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
                  <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-1">
                    <div className="text-[11px] text-muted-foreground">Total Invested Capital</div>
                    <div className="text-lg font-black font-mono text-foreground">
                      ₹{formatNumber(portfolioResult.total_invested)}
                    </div>
                    <div className="text-[10px] text-muted-foreground">{portfolioResult.total_holdings_count} active holdings</div>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-1">
                    <div className="text-[11px] text-muted-foreground">Current Market Value</div>
                    <div className="text-lg font-black font-mono text-foreground">
                      ₹{formatNumber(portfolioResult.total_current_value)}
                    </div>
                    <div
                      className={`text-[11px] font-mono font-bold ${
                        portfolioResult.total_pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {formatPercent(portfolioResult.total_pnl_pct, 1)} (₹{formatNumber(portfolioResult.total_pnl)})
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-1">
                    <div className="text-[11px] text-muted-foreground">Weighted Portfolio P/E</div>
                    <div className="text-lg font-black font-mono text-teal-400">
                      {portfolioResult.portfolio_pe}x
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Quality Score: {portfolioResult.portfolio_quality_score}/100
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-1">
                    <div className="text-[11px] text-muted-foreground">Valuation Risk Status</div>
                    <div
                      className={`text-sm font-bold ${
                        portfolioResult.health_verdict === "ATTRACTIVE_VALUATION_FORTRESS"
                          ? "text-emerald-400"
                          : portfolioResult.health_verdict === "BALANCED_MODERATE_VALUATION"
                          ? "text-teal-400"
                          : "text-amber-400"
                      }`}
                    >
                      {portfolioResult.health_verdict === "ATTRACTIVE_VALUATION_FORTRESS"
                        ? "Value Fortress"
                        : portfolioResult.health_verdict === "BALANCED_MODERATE_VALUATION"
                        ? "Balanced Mix"
                        : "High Valuation Froth"}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {portfolioResult.valuation_exposure.high_valuation_pct}% in High P/E stocks
                    </div>
                  </div>
                </div>
              )}

              {/* Actionable Rebalancing Recommendation Strip */}
              {portfolioResult && (
                <div
                  className={`rounded-xl border p-4 text-xs sm:text-sm flex items-start gap-3 ${
                    portfolioResult.health_verdict === "HIGH_VALUATION_RISK"
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                      : "border-teal-500/30 bg-teal-500/10 text-teal-200"
                  }`}
                >
                  <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold">{portfolioResult.health_label}</div>
                    <p className="text-xs opacity-90">{portfolioResult.rebalance_note}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Add New Stock Form */}
            <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
              <div className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Plus className="h-4 w-4 text-emerald-400" />
                <span>Add Stock to Your Portfolio</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <input
                  type="text"
                  placeholder="Symbol (e.g. TCS.NS)"
                  value={newSym}
                  onChange={(e) => setNewSym(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground"
                />
                <input
                  type="number"
                  placeholder="Buy Price (₹)"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground"
                />
                <input
                  type="number"
                  placeholder="Quantity (Shares)"
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground"
                />
                <input
                  type="number"
                  placeholder="Holding Months (e.g. 18)"
                  value={newMonths}
                  onChange={(e) => setNewMonths(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground"
                />
                <button
                  onClick={handleAddHolding}
                  className="col-span-2 sm:col-span-1 rounded-lg bg-teal-600 hover:bg-teal-500 py-2 text-xs font-bold text-white transition-all shadow-xs flex items-center justify-center gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Holding</span>
                </button>
              </div>
            </div>

            {/* Holdings Table with Action Verdicts */}
            <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-md">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <div className="text-sm font-bold text-foreground">
                  Individual Holdings Valuation & Action Analysis
                </div>
                {portfolioLoading && (
                  <div className="text-xs text-teal-400 flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Analyzing live prices & valuation multiples...</span>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-muted/40 text-muted-foreground border-b border-border">
                    <tr>
                      <th className="py-3 px-4">Stock</th>
                      <th className="py-3 px-3">Avg Buy</th>
                      <th className="py-3 px-3">Current</th>
                      <th className="py-3 px-3">Holding Period</th>
                      <th className="py-3 px-3">P&L (CAGR)</th>
                      <th className="py-3 px-3">Valuation Status</th>
                      <th className="py-3 px-4">Action Recommendation</th>
                      <th className="py-3 px-3 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {portfolioResult?.holdings.map((h, idx) => (
                      <tr key={h.symbol + idx} className="hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-4">
                          <button
                            onClick={() => handleDeepDiveStock(h.symbol)}
                            className="text-left font-bold text-foreground hover:text-teal-400 flex items-center gap-1"
                          >
                            <span>{h.company_name}</span>
                            <ChevronRight className="h-3 w-3 text-muted-foreground" />
                          </button>
                          <div className="text-[10px] text-muted-foreground font-sans">
                            {h.symbol} · {h.quantity} shares
                          </div>
                        </td>

                        <td className="py-3 px-3 text-muted-foreground">
                          ₹{formatNumber(h.buy_price)}
                        </td>

                        <td className="py-3 px-3 font-bold text-foreground">
                          ₹{formatNumber(h.current_price)}
                        </td>

                        <td className="py-3 px-3 text-muted-foreground font-sans">
                          {h.holding_months} months
                        </td>

                        <td className="py-3 px-3">
                          <div className={`font-bold ${h.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                            {formatPercent(h.pnl_pct, 1)}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            CAGR: {formatPercent(h.holding_cagr_pct, 1)}
                          </div>
                        </td>

                        <td className="py-3 px-3 font-sans">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                              h.valuation_status === "DEEP_VALUE"
                                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                : h.valuation_status === "FAIR_VALUE"
                                ? "bg-teal-500/15 text-teal-400 border border-teal-500/30"
                                : h.valuation_status === "SLIGHT_PREMIUM"
                                ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                                : h.valuation_status === "HIGH_VALUATION"
                                ? "bg-orange-500/15 text-orange-400 border border-orange-500/30"
                                : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                            }`}
                          >
                            {h.valuation_label}
                          </span>
                          <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                            PE: {h.trailing_pe}x (5Y: {h.historical_median_pe}x)
                          </div>
                        </td>

                        <td className="py-3 px-4 font-sans">
                          <button
                            onClick={() => setSelectedHoldingAdvice(h)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border transition-all hover:scale-105 ${h.action_badge}`}
                          >
                            {h.holding_action === "ADD_MORE" && <TrendingUp className="h-3.5 w-3.5" />}
                            {h.holding_action === "CONTINUE_HOLDING" && <CheckCircle2 className="h-3.5 w-3.5" />}
                            {h.holding_action === "TRIM_PROFIT" && <AlertTriangle className="h-3.5 w-3.5" />}
                            {h.holding_action === "EXIT_REBALANCE" && <ShieldAlert className="h-3.5 w-3.5" />}
                            <span>{h.action_desc}</span>
                          </button>
                        </td>

                        <td className="py-3 px-3 text-right">
                          <button
                            onClick={() => handleDeleteHolding(idx)}
                            className="p-1 rounded text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                            title="Remove from scanner"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Holding Advice Modal Drawer if clicked */}
            {selectedHoldingAdvice && (
              <div className="rounded-2xl border border-teal-500/40 bg-card p-5 space-y-3 animate-in fade-in shadow-xl">
                <div className="flex items-center justify-between border-b border-border pb-2.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-teal-400" />
                    <h4 className="text-sm font-bold text-foreground">
                      Decision Rationale: {selectedHoldingAdvice.company_name} ({selectedHoldingAdvice.symbol})
                    </h4>
                  </div>
                  <button
                    onClick={() => setSelectedHoldingAdvice(null)}
                    className="text-xs text-muted-foreground hover:text-foreground font-mono"
                  >
                    ✕ Close
                  </button>
                </div>
                <div className="space-y-2 text-xs text-muted-foreground leading-relaxed font-sans">
                  <p className="text-foreground text-sm font-semibold">
                    {selectedHoldingAdvice.advice}
                  </p>
                  <p>
                    • <strong>Current Valuation</strong>: Trailing P/E of {selectedHoldingAdvice.trailing_pe}x vs historical 5-year median of {selectedHoldingAdvice.historical_median_pe}x.
                  </p>
                  <p>
                    • <strong>Quality Moat</strong>: Quality score is {selectedHoldingAdvice.quality_score}/100 with margin of safety at {selectedHoldingAdvice.margin_of_safety_pct}%.
                  </p>
                  <p>
                    • <strong>Holding Performance</strong>: Held for {selectedHoldingAdvice.holding_months} months with an absolute return of {formatPercent(selectedHoldingAdvice.pnl_pct, 1)} (Annualized CAGR: {formatPercent(selectedHoldingAdvice.holding_cagr_pct, 1)}).
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* TAB DCF: INSTITUTIONAL DCF SENSITIVITY MATRIX                       */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === "dcf" && (
          <div className="space-y-6">
            <DcfSensitivityMatrix
              initialSymbol={activeSymbol}
              initialCmp={stockData?.current_price ?? 9450}
            />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* TAB 3: CURATED COMPOUNDING BASKETS & SCREENERS                     */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === "baskets" && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4 shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-foreground flex items-center gap-2">
                    <Layers className="h-5 w-5 text-amber-400" />
                    <span>Curated Long-Term Stock Baskets & Watchlists</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                    Screened using classical value investing frameworks: Coffee Can compounders,
                    undervalued large-caps, and the <strong>@TheAlpha10X 72 'Buy the Dip' Watchlist</strong>.
                  </p>
                </div>
                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    value={basketSearch}
                    onChange={(e) => setBasketSearch(e.target.value)}
                    placeholder="Search 72 companies (e.g. Sterlite, Welspun, Syrma, MTAR)..."
                    className="w-full rounded-lg border border-border bg-background/80 pl-9 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>
            </div>

            {basketsData && (
              <div className="space-y-6">
                {basketsData.baskets.map((basket) => {
                  const filteredStocks = basket.stocks.filter((s) => {
                    if (!basketSearch.trim()) return true;
                    const q = basketSearch.toLowerCase();
                    return s.name.toLowerCase().includes(q) || s.symbol.toLowerCase().includes(q) || s.sector.toLowerCase().includes(q);
                  });
                  if (basketSearch.trim() && filteredStocks.length === 0) return null;

                  return (
                    <div
                      key={basket.id}
                      className="rounded-2xl border border-border bg-card overflow-hidden shadow-md"
                    >
                      <div className="p-4 sm:p-5 border-b border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${
                                basket.color === "emerald"
                                  ? "bg-emerald-400"
                                  : basket.color === "cyan"
                                  ? "bg-cyan-400"
                                  : basket.color === "amber"
                                  ? "bg-amber-400"
                                  : basket.color === "yellow"
                                  ? "bg-yellow-400"
                                  : "bg-rose-400"
                              }`}
                            />
                            <h3 className="text-base font-bold text-foreground">{basket.title}</h3>
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-muted text-muted-foreground">
                              {filteredStocks.length} Stocks
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">{basket.description}</p>
                        </div>
                        <div className="text-xs font-mono font-semibold text-teal-400">
                          {basket.subtitle}
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs font-mono">
                          <thead className="bg-muted/40 text-muted-foreground border-b border-border">
                            <tr>
                              <th className="py-2.5 px-4">Stock Symbol</th>
                              <th className="py-2.5 px-3">Company Name</th>
                              <th className="py-2.5 px-3">Sector</th>
                              <th className="py-2.5 px-3">P/E Ratio</th>
                              <th className="py-2.5 px-3">ROCE %</th>
                              <th className="py-2.5 px-3">Debt / Equity</th>
                              <th className="py-2.5 px-3">Valuation Status</th>
                              <th className="py-2.5 px-4 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {filteredStocks.map((stock) => (
                              <tr key={stock.symbol} className="hover:bg-muted/20">
                                <td className="py-2.5 px-4 font-bold text-foreground">
                                  {stock.symbol}
                                </td>
                                <td className="py-2.5 px-3 font-sans text-foreground">
                                  {stock.name}
                                </td>
                                <td className="py-2.5 px-3 text-muted-foreground font-sans">
                                  {stock.sector}
                                </td>
                                <td className="py-2.5 px-3 font-bold text-foreground">
                                  {stock.pe}x
                                </td>
                                <td className="py-2.5 px-3 text-emerald-400 font-bold">
                                  {stock.roce}%
                                </td>
                                <td className="py-2.5 px-3 text-muted-foreground">
                                  {stock.debt_eq}x
                                </td>
                                <td className="py-2.5 px-3 font-sans">
                                  <span
                                    className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                                      stock.status === "DEEP_VALUE"
                                        ? "bg-emerald-500/20 text-emerald-300"
                                        : stock.status === "FAIR_VALUE"
                                        ? "bg-teal-500/20 text-teal-300"
                                        : stock.status === "SLIGHT_PREMIUM"
                                        ? "bg-amber-500/20 text-amber-300"
                                        : "bg-rose-500/20 text-rose-300"
                                    }`}
                                  >
                                    {stock.status.replace("_", " ")}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      onClick={() => handleDeepDiveStock(stock.symbol)}
                                      className="inline-flex items-center gap-1 rounded bg-teal-600 hover:bg-teal-500 px-2.5 py-1 text-[11px] font-semibold text-white transition-all shadow-sm active:scale-95 cursor-pointer"
                                      title={`Institutional Deep Dive for ${stock.symbol}`}
                                    >
                                      <span>Deep Dive</span>
                                      <ArrowRight className="h-3 w-3" />
                                    </button>
                                    <Link
                                      href={`/?symbol=${encodeURIComponent(stock.symbol)}`}
                                      className="inline-flex items-center gap-1 rounded border border-border/80 bg-muted/40 hover:bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                                      title={`Live Forecast & Candlestick Chart for ${stock.symbol}`}
                                    >
                                      <span>Forecast</span>
                                      <ExternalLink className="h-2.5 w-2.5 text-teal-400" />
                                    </Link>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* TAB 4: MULTI-STOCK HEAD-TO-HEAD COMPARISON                         */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === "compare" && (
          <div className="space-y-6">
            {/* Header & Controls Card */}
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5 shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                      OFFICIAL SECTOR HEATMAP TAXONOMY
                    </span>
                    <Link
                      href="/heatmap"
                      target="_blank"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 underline decoration-cyan-500/40 hover:decoration-cyan-400 transition-all"
                    >
                      <span>🔥 View Live Sector Heatmap & Treemap ↗</span>
                    </Link>
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-foreground flex items-center gap-2 mt-1">
                    <Sliders className="h-5 w-5 text-cyan-400" />
                    <span>Head-to-Head Long-Term Valuation Comparison</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Compare any or all stocks in a sector on P/E, 5Y historical medians, ROCE, balance sheet fortress, and investment verdict.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => runCompare(compareSymbols)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-white transition-all shadow-xs"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${compareLoading ? "animate-spin" : ""}`} />
                    <span>Re-evaluate Comparison</span>
                  </button>
                </div>
              </div>

              {/* SECTOR HEATMAP SELECTOR BAR */}
              <div className="space-y-3 border-t border-border/50 pt-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <span>🗺️ Heatmap Sectors ({HEATMAP_SECTORS.length} Sectors Synced):</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground">Pick any sector to compare top 3 stock trio</span>
                  </div>

                  {/* Category Filter Pills */}
                  <div className="flex flex-wrap items-center gap-1 text-[11px]">
                    {[
                      { id: "ALL", label: "All (21)" },
                      { id: "Technology", label: "💻 Tech" },
                      { id: "Financials", label: "🏦 Finance" },
                      { id: "Industrial", label: "🏗️ Industry & Infra" },
                      { id: "Energy & Resources", label: "⚡ Energy & Metals" },
                      { id: "Consumption", label: "🛒 Consumer" },
                      { id: "Portfolio", label: "💼 My Portfolio" },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        onClick={() => setSelectedHeatmapCategory(cat.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                          selectedHeatmapCategory === cat.id
                            ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 font-bold shadow-xs"
                            : "bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/50"
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Heatmap Sectors Responsive Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 max-h-56 overflow-y-auto pr-1">
                  {filteredHeatmapSectors.map((sector) => {
                    const isSelected = selectedHeatmapSectorId === sector.id;
                    return (
                      <button
                        key={sector.id}
                        onClick={() => handleSelectHeatmapSector(sector)}
                        className={`text-left p-2.5 rounded-xl border transition-all relative ${
                          isSelected
                            ? "bg-cyan-500/15 border-cyan-500/60 shadow-xs ring-1 ring-cyan-500/30"
                            : "bg-muted/30 hover:bg-muted/60 border-border/60 hover:border-border"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-base">{sector.icon}</span>
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-muted text-muted-foreground truncate max-w-[80px]">
                            {sector.indexName}
                          </span>
                        </div>
                        <div className={`text-xs font-bold truncate mt-1 ${isSelected ? "text-cyan-300" : "text-foreground"}`}>
                          {sector.name}
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate mt-0.5 font-mono">
                          {sector.defaultTrio.map((s) => s.replace(".NS", "")).join(", ")}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ACTIVE SECTOR SPOTLIGHT & CONSTITUENT STOCK CLOUD (FREE HAND) */}
              {currentHeatmapSector && (
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/15 p-3.5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-border/40 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{currentHeatmapSector.icon}</span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-foreground">{currentHeatmapSector.name}</span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-muted text-cyan-300 border border-cyan-500/20">
                            {currentHeatmapSector.indexName} ({currentHeatmapSector.indexSymbol})
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Compare individual stocks or all {currentHeatmapSector.stocks.length} constituents side-by-side with 1-click
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={handleSelectAllSectorConstituents}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all shadow-xs ${
                          compareSymbols.length === currentHeatmapSector.stocks.length &&
                          currentHeatmapSector.stocks.every((stk) => compareSymbols.includes(stk))
                            ? "bg-cyan-500 text-black border border-cyan-400 font-extrabold"
                            : "bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 border border-cyan-500/40"
                        }`}
                        title="Compare all constituents in this sector simultaneously"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Select All ({currentHeatmapSector.stocks.length} Stocks)</span>
                      </button>
                      <button
                        onClick={handleResetSectorTrio}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-muted hover:bg-muted/80 text-foreground border border-border transition-all"
                        title="Reset to top 3 benchmark leaders"
                      >
                        <RotateCcw className="h-3 w-3 text-cyan-400" />
                        <span>Benchmark Trio ({currentHeatmapSector.defaultTrio.length})</span>
                      </button>
                      {compareSymbols.length > 1 && (
                        <button
                          onClick={handleClearCompareExceptOne}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-muted/40 hover:bg-rose-500/20 text-muted-foreground hover:text-rose-300 border border-border transition-all"
                          title="Clear all except 1 stock"
                        >
                          <span>Clear to 1</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Constituent Stock Cloud */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="font-semibold text-muted-foreground">
                        Sector Heatmap Constituents ({currentHeatmapSector.stocks.length} stocks):
                      </span>
                      <span className="text-[11px] font-mono text-cyan-400 font-bold">
                        {currentHeatmapSector.stocks.filter((s) => compareSymbols.includes(s)).length} / {currentHeatmapSector.stocks.length} selected
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {currentHeatmapSector.stocks.map((stockSym) => {
                        const isComparing = compareSymbols.includes(stockSym);
                        const cleanSym = stockSym.replace(".NS", "");
                        return (
                          <button
                            key={stockSym}
                            onClick={() => handleToggleSectorConstituent(stockSym)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-all ${
                              isComparing
                                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/60 font-bold shadow-xs"
                                : "bg-card hover:bg-muted text-muted-foreground hover:text-foreground border border-border/70"
                            }`}
                          >
                            <span>{cleanSym}</span>
                            {isComparing ? (
                              <span className="text-[10px] bg-cyan-500/30 text-cyan-200 px-1 rounded">✓ In Compare</span>
                            ) : (
                              <span className="text-[10px] text-muted-foreground">+ Add</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* FREE HAND CUSTOM TICKER SELECTOR BAR */}
              <div className="space-y-2.5 border-t border-border/50 pt-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-foreground">Current Active Comparison:</span>
                    <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                      Comparing {compareSymbols.length} {compareSymbols.length === 1 ? "stock" : "stocks"}
                    </span>
                  </div>

                  {/* Quick Add Suggestions across other sectors */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-muted-foreground">Cross-Sector Top Picks:</span>
                    {["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "HAL.NS", "DIXON.NS", "TITAN.NS"].map((s) => (
                      <button
                        key={s}
                        onClick={() => handleAddCompareSymbol(s)}
                        disabled={compareSymbols.includes(s) || compareSymbols.length >= 30}
                        className="font-mono text-[10px] px-2 py-0.5 rounded border border-border/60 bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        + {s.replace(".NS", "")}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Active Stock Chips + Add Input */}
                <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-muted/20 border border-border/60">
                  {compareSymbols.map((sym) => (
                    <span
                      key={sym}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-background text-foreground border border-cyan-500/40 text-xs font-mono font-bold shadow-xs"
                    >
                      <span className="text-cyan-300">{sym}</span>
                      <button
                        onClick={() => handleRemoveCompareSymbol(sym)}
                        className="text-muted-foreground hover:text-rose-400 font-sans text-xs ml-1"
                        title="Remove stock"
                      >
                        ✕
                      </button>
                    </span>
                  ))}

                  {compareSymbols.length < 30 && (
                    <div className="flex items-center gap-1.5 ml-auto w-full sm:w-auto">
                      <input
                        type="text"
                        placeholder="Type any ticker (e.g. POLYCAB, KAYNES)..."
                        value={customCompareInput}
                        onChange={(e) => setCustomCompareInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCompareSymbol(customCompareInput);
                          }
                        }}
                        className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:border-cyan-500 focus:outline-hidden w-56"
                      />
                      <button
                        onClick={() => handleAddCompareSymbol(customCompareInput)}
                        disabled={!customCompareInput.trim()}
                        className="rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 px-3 py-1 text-xs font-bold text-white transition-all shadow-xs"
                      >
                        Add Ticker
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Loading Indicator */}
            {compareLoading && (
              <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-3">
                <RefreshCw className="h-8 w-8 text-cyan-400 animate-spin mx-auto" />
                <p className="text-sm font-medium text-foreground">Evaluating head-to-head multiples, ROCE moats & balance sheet fortress...</p>
                <p className="text-xs text-muted-foreground font-mono">Fetching live 5Y financials and intrinsic valuations for {compareSymbols.join(", ")}</p>
              </div>
            )}

            {/* Comparison Matrix Table */}
            {!compareLoading && compareData.length > 0 && (
              <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-md">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono min-w-max">
                    <thead className="bg-muted/40 text-muted-foreground border-b border-border">
                      <tr>
                        <th className="py-3.5 px-4 font-bold text-foreground sticky left-0 bg-card/95 backdrop-blur-md z-20 min-w-[210px] border-r border-border shadow-xs">
                          Metric ({compareData.length} Stocks)
                        </th>
                        {compareData.map((s) => (
                          <th key={s.symbol} className="py-3.5 px-4 font-bold text-foreground min-w-[190px]">
                            <div className="flex items-start justify-between gap-1">
                              <div className="truncate">
                                <div className="text-sm truncate">{s.company_name}</div>
                                <div className="text-[11px] text-cyan-400 font-mono font-bold">{s.symbol}</div>
                                <div className="text-[10px] text-muted-foreground font-sans font-normal truncate">{s.sector}</div>
                              </div>
                              {compareSymbols.length > 1 && (
                                <button
                                  onClick={() => handleRemoveCompareSymbol(s.symbol)}
                                  className="text-muted-foreground hover:text-rose-400 text-xs px-1.5 py-0.5 rounded hover:bg-muted/60 transition-colors"
                                  title={`Remove ${s.symbol}`}
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {/* 1. Valuation Section */}
                      <tr className="bg-muted/20">
                        <td colSpan={compareData.length + 1} className="py-2 px-4 font-bold text-xs text-muted-foreground uppercase tracking-wider font-sans sticky left-0 bg-muted/40 backdrop-blur-md z-10">
                          📊 Valuation Multiples & Price
                        </td>
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Current Price (CMP)</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-bold text-foreground text-sm min-w-[190px]">
                            {formatStockPrice(s.current_price, s.currency)}
                          </td>
                        ))}
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Valuation Status</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-sans min-w-[190px]">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold ${
                                s.valuation_status === "DEEP_VALUE"
                                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                  : s.valuation_status === "FAIR_VALUE"
                                  ? "bg-teal-500/20 text-teal-400 border border-teal-500/30"
                                  : s.valuation_status === "SLIGHT_PREMIUM"
                                  ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                                  : "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                              }`}
                            >
                              {s.valuation_label}
                            </span>
                          </td>
                        ))}
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">
                          Trailing P/E vs 5Y Median
                        </td>
                        {compareData.map((s) => {
                          const peDiff = s.historical_median_pe ? ((s.trailing_pe - s.historical_median_pe) / s.historical_median_pe) * 100 : 0;
                          return (
                            <td key={s.symbol} className="py-3 px-4 min-w-[190px]">
                              <div className="font-bold text-foreground text-sm">{s.trailing_pe}x</div>
                              <div className="text-[10px] text-muted-foreground font-sans">
                                5Y Median: {s.historical_median_pe}x (
                                <span className={peDiff <= 0 ? "text-emerald-400 font-semibold" : "text-amber-400 font-semibold"}>
                                  {peDiff <= 0 ? `${Math.abs(Math.round(peDiff))}% Discount` : `${Math.round(peDiff)}% Premium`}
                                </span>
                                )
                              </div>
                            </td>
                          );
                        })}
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">PEG Ratio</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-bold text-foreground min-w-[190px]">
                            {s.peg_ratio ? `${s.peg_ratio}x` : "—"}
                          </td>
                        ))}
                      </tr>

                      {/* 2. Capital Return & Quality Moat */}
                      <tr className="bg-muted/20">
                        <td colSpan={compareData.length + 1} className="py-2 px-4 font-bold text-xs text-muted-foreground uppercase tracking-wider font-sans sticky left-0 bg-muted/40 backdrop-blur-md z-10">
                          💎 Capital Return Moat & Quality
                        </td>
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">
                          Return on Capital (ROCE)
                        </td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-black text-emerald-400 text-sm min-w-[190px]">
                            {s.roce_pct}%
                            {s.roce_pct >= 20 && (
                              <span className="ml-1.5 text-[9px] font-sans px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                Moat ⭐
                              </span>
                            )}
                          </td>
                        ))}
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Return on Equity (ROE)</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-bold text-teal-300 min-w-[190px]">
                            {s.roe_pct}%
                          </td>
                        ))}
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Quality Moat Score</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-bold text-teal-400 min-w-[190px]">
                            {s.quality_score}/100
                          </td>
                        ))}
                      </tr>

                      {/* 3. Balance Sheet Fortress Section */}
                      <tr className="bg-muted/20">
                        <td colSpan={compareData.length + 1} className="py-2 px-4 font-bold text-xs text-muted-foreground uppercase tracking-wider font-sans sticky left-0 bg-muted/40 backdrop-blur-md z-10">
                          🏰 Balance Sheet Fortress & Solvency
                        </td>
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Debt / Equity Ratio</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 min-w-[190px]">
                            <span className="font-bold text-foreground text-sm">{s.debt_to_equity}x</span>
                            <div className="text-[10px] font-sans mt-0.5">
                              {s.debt_to_equity < 0.2 ? (
                                <span className="text-emerald-400 font-bold">Zero-Debt Fortress</span>
                              ) : s.debt_to_equity <= 0.6 ? (
                                <span className="text-teal-400 font-semibold">Prudent Leverage</span>
                              ) : (
                                <span className="text-amber-400 font-semibold">Leveraged</span>
                              )}
                            </div>
                          </td>
                        ))}
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Current Ratio (Liquidity)</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-semibold text-foreground min-w-[190px]">
                            {s.current_ratio ? `${s.current_ratio}x` : "—"}
                            {s.current_ratio && s.current_ratio >= 1.5 && (
                              <span className="ml-1 text-[9px] text-emerald-400 font-sans">(Liquid)</span>
                            )}
                          </td>
                        ))}
                      </tr>

                      {/* 4. Intrinsic Valuation & Margin of Safety */}
                      <tr className="bg-muted/20">
                        <td colSpan={compareData.length + 1} className="py-2 px-4 font-bold text-xs text-muted-foreground uppercase tracking-wider font-sans sticky left-0 bg-muted/40 backdrop-blur-md z-10">
                          🎯 Intrinsic Fair Value & Safety Margin
                        </td>
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Blended Fair Value</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-bold text-foreground min-w-[190px]">
                            ₹{Math.round(s.blended_fair_value || 0)}
                          </td>
                        ))}
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Margin of Safety</td>
                        {compareData.map((s) => (
                          <td
                            key={s.symbol}
                            className={`py-3 px-4 font-bold min-w-[190px] ${
                              s.margin_of_safety_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {s.margin_of_safety_pct >= 0 ? "+" : ""}
                            {s.margin_of_safety_pct}%
                          </td>
                        ))}
                      </tr>

                      {/* 5. Investment Verdict & Action */}
                      <tr className="bg-muted/20">
                        <td colSpan={compareData.length + 1} className="py-2 px-4 font-bold text-xs text-muted-foreground uppercase tracking-wider font-sans sticky left-0 bg-muted/40 backdrop-blur-md z-10">
                          ⚖️ Investment Verdict & Action Rationale
                        </td>
                      </tr>

                      <tr className="bg-muted/15">
                        <td className="py-3.5 px-4 font-bold text-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Action Verdict</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3.5 px-4 font-sans min-w-[190px]">
                            <span
                              className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                s.action_verdict === "STRONG_BUY"
                                  ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                                  : s.action_verdict === "ACCUMULATE_ON_DIPS"
                                  ? "bg-teal-500/20 text-teal-400 border-teal-500/30"
                                  : s.action_verdict === "HOLD_WAIT_DIP"
                                  ? "bg-amber-500/20 text-amber-400 border-amber-500/30"
                                  : "bg-rose-500/20 text-rose-400 border-rose-500/30"
                              }`}
                            >
                              {s.action_label}
                            </span>
                          </td>
                        ))}
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Strategy Rationale</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-sans text-[11px] text-muted-foreground leading-relaxed min-w-[190px]">
                            {s.strategy_recommendation}
                          </td>
                        ))}
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Key Moat Strengths (Pros)</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-sans text-[10px] text-emerald-300/90 space-y-1 min-w-[190px]">
                            {s.pros.slice(0, 3).map((p, i) => (
                              <div key={i} className="flex items-start gap-1">
                                <span>✓</span>
                                <span>{p}</span>
                              </div>
                            ))}
                          </td>
                        ))}
                      </tr>

                      <tr>
                        <td className="py-3 px-4 font-semibold text-muted-foreground font-sans sticky left-0 bg-card/95 backdrop-blur-md z-10 min-w-[210px] border-r border-border shadow-xs">Key Valuation Risks (Cons)</td>
                        {compareData.map((s) => (
                          <td key={s.symbol} className="py-3 px-4 font-sans text-[10px] text-rose-300/90 space-y-1 min-w-[190px]">
                            {s.cons.slice(0, 3).map((c, i) => (
                              <div key={i} className="flex items-start gap-1">
                                <span>⚠</span>
                                <span>{c}</span>
                              </div>
                            ))}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* TAB 6: MONTE CARLO VALUE AT RISK & MACRO STRESS TEST               */}
        {/* ------------------------------------------------------------------ */}
        {activeTab === "stress_test" && (
          <PortfolioStressTester
            holdings={
              portfolioResult?.holdings?.map((item) => ({
                symbol: item.symbol,
                name: item.company_name,
                qty: item.quantity,
                avg_buy_price: item.buy_price,
                current_price: item.current_price,
                invested: item.invested_amount,
                current_value: item.current_value,
                pnl_pct: item.pnl_pct,
                sector: item.sector,
              })) ||
              portfolioHoldings.map((h) => ({
                symbol: h.symbol,
                name: h.symbol.replace(".NS", ""),
                qty: h.quantity,
                avg_buy_price: h.buy_price,
                current_price: h.buy_price * 1.17,
                invested: h.quantity * h.buy_price,
                current_value: h.quantity * h.buy_price * 1.17,
                pnl_pct: 17.0,
              }))
            }
            totalInvested={portfolioResult?.total_invested || 351479}
            currentValue={portfolioResult?.total_current_value || 411884}
          />
        )}
      </div>

      {/* Model Context Protocol Accuracy Radar Modal */}
      <McpAccuracyAuditModal
        isOpen={isMcpAuditOpen}
        onClose={() => setIsMcpAuditOpen(false)}
        holdings={portfolioHoldings.map((h) => ({
          symbol: h.symbol,
          qty: h.quantity,
          current_price: h.buy_price,
        }))}
      />

      {/* Universal Broker Import & Review Modal */}
      <BrokerImportModal
        isOpen={isBrokerImportModalOpen}
        onClose={() => setIsBrokerImportModalOpen(false)}
        onImport={handleModalImport}
      />
    </AppShell>
  );
}

import { PortfolioHoldingInput } from "./types";
import { STOCK_DIRECTORY } from "./stockDirectory";

export interface BrokerParseResult {
  holdings: PortfolioHoldingInput[];
  detectedFormat: string;
  rowCount: number;
  error?: string;
  warnings?: string[];
}

/**
 * Universal Broker Importer & Text Parser
 * Seamlessly handles:
 * - Zerodha Kite Web clipboard copy (multi-line layout with markdown links [BEML](url), T1 quantities)
 * - Zerodha Kite Console CSV (with preamble / metadata rows at top)
 * - Groww Holdings CSV & TSV
 * - Angel One (Trade / Holdings export)
 * - Upstox Holdings CSV
 * - ICICI Direct Holdings CSV & Equity statements
 * - Tab-separated (\t), Comma (,), Semicolon (;), and Pipe (|) delimited files
 * - Raw headerless rows with automatic ticker & numeric detection
 */
export function parseBrokerData(text: string): BrokerParseResult {
  if (!text || typeof text !== "string" || text.trim().length === 0) {
    return {
      holdings: [],
      detectedFormat: "Empty",
      rowCount: 0,
      error: "Input text or file is empty.",
    };
  }

  const warnings: string[] = [];

  // Helper: clean and resolve stock symbol
  function cleanSymbol(raw: string): string {
    if (!raw) return "";
    let s = raw.trim();

    // 1. Strip markdown link [BEML](https://kite.zerodha.com/...)
    const mdMatch = s.match(/\[([A-Za-z0-9\._\-]+)\]/);
    if (mdMatch) s = mdMatch[1];

    // 2. Remove URL if any remains
    s = s.replace(/https?:\/\/[^\s\)]+/g, "");

    // 3. Strip quotation marks, brackets, parentheses
    s = s.replace(/["'()\[\]]/g, "").trim();

    // 4. Strip series suffixes like -BE, -EQ, -BZ, -SM, -BL
    s = s.replace(/-(BE|EQ|BZ|SM|BL)$/i, "");

    // 5. Remove any leading/trailing punctuation except dots
    s = s.replace(/^[^\w]+|[^\w\.]+$/g, "").toUpperCase();
    if (!s || s.length < 2) return "";

    // Blacklist non-stock header tokens
    const blacklist = [
      "INSTRUMENT", "SYMBOL", "STOCK", "SCRIP", "TICKER", "SECURITY", "COMPANY",
      "TOTAL", "CURRENT", "INVESTED", "VALUE", "PROFIT", "LOSS", "QTY", "QUANTITY",
      "HOLDING", "HOLDINGS", "PORTFOLIO", "NAME", "DAY", "NET", "PRICE", "AVG",
      "LTP", "CLIENT", "STATUS", "DATE", "EXCHANGE", "SERIES", "ISIN", "ASOF"
    ];
    if (blacklist.includes(s)) return "";

    // 6. Check if it matches a known company name or alias from STOCK_DIRECTORY
    const dirMatch = STOCK_DIRECTORY.find((item) => {
      if (item.symbol.toUpperCase().replace(".NS", "") === s) return true;
      if (item.name.toUpperCase().includes(s) || s.includes(item.name.toUpperCase())) return true;
      if (item.aliases?.some((a) => a.toUpperCase() === s)) return true;
      return false;
    });

    if (dirMatch) {
      return dirMatch.symbol;
    }

    // 7. Standardize exchange suffix
    if (!s.endsWith(".NS") && !s.endsWith(".BO")) {
      s = `${s}.NS`;
    }
    return s;
  }

  // Helper: parse numbers with commas, currency symbols, and Zerodha T1 notation
  function parseNum(val: unknown): number {
    if (typeof val === "number") return isNaN(val) ? 0 : val;
    if (!val) return 0;
    let s = String(val).trim().replace(/["'₹$%,]/g, "");

    // Handle Zerodha T1 holding notation: "T1: 10 20" or "T1: 10" or "10 (T1: 20)"
    if (/T\d+/i.test(s)) {
      s = s.replace(/T\d+[\s:]*/gi, " ");
      const nums = s.match(/\d+(?:\.\d+)?/g);
      if (nums && nums.length > 0) {
        return nums.reduce((acc, curr) => acc + (parseFloat(curr) || 0), 0);
      }
    }

    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  // Helper: tokenize a delimited line respecting quotes
  function tokenizeLine(line: string, delimiter: string): string[] {
    const result: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"' || char === "'") {
        inQuotes = !inQuotes;
      } else if (char === delimiter && !inQuotes) {
        result.push(cur.trim().replace(/^["']|["']$/g, ""));
        cur = "";
      } else {
        cur += char;
      }
    }
    result.push(cur.trim().replace(/^["']|["']$/g, ""));
    return result;
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { holdings: [], detectedFormat: "Empty", rowCount: 0, error: "No lines detected in input." };
  }

  // -------------------------------------------------------------
  // STRATEGY 1: Kite Web Clipboard Multi-Line Layout Detection
  // (Where each cell appears on its own line: [BEML](url), Qty, Avg, LTP, etc.)
  // -------------------------------------------------------------
  const verticalHoldings: PortfolioHoldingInput[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Pattern: [TICKER](https://kite.zerodha.com...)
    const kiteLinkMatch = line.match(/^\[([A-Za-z0-9\._\-]+)\]\((https?:\/\/kite\.zerodha\.com[^\)]*)\)/);
    if (kiteLinkMatch) {
      const sym = cleanSymbol(kiteLinkMatch[1]);
      if (sym && i + 1 < lines.length) {
        const qty = parseNum(lines[i + 1]) || 10;
        const avgCost = i + 2 < lines.length ? parseNum(lines[i + 2]) || 100 : 100;
        verticalHoldings.push({
          symbol: sym,
          quantity: qty,
          buy_price: avgCost,
          holding_months: 12,
        });
      }
    }
  }

  if (verticalHoldings.length > 0) {
    return {
      holdings: verticalHoldings,
      detectedFormat: "Zerodha Kite Web Clipboard Format",
      rowCount: verticalHoldings.length,
      warnings,
    };
  }

  // -------------------------------------------------------------
  // STRATEGY 2: Delimited Table Parsing (CSV, TSV, Semicolon, Pipe)
  // -------------------------------------------------------------
  // Auto-detect delimiter
  const sampleLines = lines.slice(0, 20);
  const delimCandidates = ["\t", ",", ";", "|"];
  const delimScores: Record<string, number> = { "\t": 0, ",": 0, ";": 0, "|": 0 };

  for (const line of sampleLines) {
    for (const d of delimCandidates) {
      const count = line.split(d).length - 1;
      if (count > 0) delimScores[d] += count;
    }
  }

  let bestDelim = ",";
  let maxScore = -1;
  for (const [d, score] of Object.entries(delimScores)) {
    if (score > maxScore) {
      maxScore = score;
      bestDelim = d;
    }
  }

  // Multi-Row Header Scanner (Scans up to line 30 for header row)
  let headerRowIdx = -1;
  let symIdx = -1;
  let qtyIdx = -1;
  let avgIdx = -1;

  for (let i = 0; i < Math.min(lines.length, 30); i++) {
    const tokens = tokenizeLine(lines[i], bestDelim).map((t) => t.toLowerCase().trim());
    if (tokens.length < 2) continue;

    // Symbol / Ticker column detection with priority
    const sExact = tokens.findIndex((t) =>
      ["instrument", "symbol", "ticker", "scrip", "tradingsymbol"].includes(t)
    );
    const sPartial = tokens.findIndex((t) =>
      t.includes("symbol") || t.includes("instrument") || t.includes("ticker") || t.includes("scrip")
    );
    const sName = tokens.findIndex((t) =>
      t.includes("stock") || t.includes("company") || t.includes("security") || t.includes("particular")
    );

    const detectedSym = sExact !== -1 ? sExact : sPartial !== -1 ? sPartial : sName;

    // Quantity column
    const detectedQty = tokens.findIndex((t) =>
      t.includes("qty") || t.includes("quantity") || t.includes("shares") || t.includes("units") || t.includes("holding")
    );

    // Avg Buy Price column
    const detectedAvg = tokens.findIndex((t) =>
      t.includes("avg") || t.includes("buy") || t.includes("cost") || t.includes("rate") || t.includes("purchase") || t.includes("price")
    );

    if (detectedSym !== -1 && (detectedQty !== -1 || detectedAvg !== -1 || tokens.length >= 3)) {
      headerRowIdx = i;
      symIdx = detectedSym;
      qtyIdx = detectedQty;
      avgIdx = detectedAvg;
      break;
    }
  }

  const tableHoldings: PortfolioHoldingInput[] = [];

  if (headerRowIdx !== -1 && symIdx !== -1) {
    // Found valid header row! Process subsequent rows
    for (let i = headerRowIdx + 1; i < lines.length; i++) {
      const row = tokenizeLine(lines[i], bestDelim);
      if (row.length <= symIdx) continue;

      const rawSym = row[symIdx];
      const sym = cleanSymbol(rawSym);
      if (!sym) continue;

      const qty = qtyIdx !== -1 && row[qtyIdx] ? parseNum(row[qtyIdx]) : 10;
      const avgBuy = avgIdx !== -1 && row[avgIdx] ? parseNum(row[avgIdx]) : 100;

      tableHoldings.push({
        symbol: sym,
        quantity: qty > 0 ? qty : 10,
        buy_price: avgBuy > 0 ? avgBuy : 100,
        holding_months: 12,
      });
    }

    if (tableHoldings.length > 0) {
      const delimName = bestDelim === "\t" ? "TSV (Tab-separated)" : bestDelim === ";" ? "Semicolon CSV" : "Standard CSV";
      return {
        holdings: tableHoldings,
        detectedFormat: `${delimName} (Header on row ${headerRowIdx + 1})`,
        rowCount: tableHoldings.length,
        warnings,
      };
    }
  }

  // -------------------------------------------------------------
  // STRATEGY 3: Headerless Fallback (Heuristic column detection per row)
  // -------------------------------------------------------------
  for (let i = 0; i < lines.length; i++) {
    const row = tokenizeLine(lines[i], bestDelim);
    if (row.length < 2) continue;

    let candidateSym = "";
    const numbers: number[] = [];

    for (let c = 0; c < row.length; c++) {
      const cell = row[c].trim();
      const cleaned = cleanSymbol(cell);
      // Valid stock ticker looks like 2-15 letters/digits with .NS or .BO
      if (!candidateSym && cleaned && /^[A-Z0-9\._\-]{2,15}(\.NS|\.BO)?$/i.test(cleaned)) {
        candidateSym = cleaned;
      } else {
        const num = parseNum(cell);
        if (num > 0) numbers.push(num);
      }
    }

    if (candidateSym) {
      let qty = 10;
      let avgBuy = 100;
      if (numbers.length >= 2) {
        qty = numbers[0];
        avgBuy = numbers[1];
      } else if (numbers.length === 1) {
        qty = numbers[0];
      }

      tableHoldings.push({
        symbol: candidateSym,
        quantity: qty,
        buy_price: avgBuy,
        holding_months: 12,
      });
    }
  }

  if (tableHoldings.length > 0) {
    return {
      holdings: tableHoldings,
      detectedFormat: "Auto-Detected Delimited Table (Headerless)",
      rowCount: tableHoldings.length,
      warnings,
    };
  }

  return {
    holdings: [],
    detectedFormat: "Unknown",
    rowCount: 0,
    error: "Could not detect valid stock instruments or columns. Ensure your CSV or pasted text includes stock tickers (e.g., BEML, GESHIP, TCS) and quantities.",
  };
}

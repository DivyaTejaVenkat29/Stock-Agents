const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  INR: "₹",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
};

export function currencySymbol(currency: string | null | undefined): string {
  if (!currency) return "$";
  return CURRENCY_SYMBOLS[currency] ?? `${currency} `;
}

/** Format currency amounts. Large figures (>= 1M) are formatted compactly (M/B/T), stock prices (< 1M) format with commas. */
export function formatMoney(
  value: number | null | undefined,
  currency?: string | null,
  digits = 2,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const sym = currencySymbol(currency);
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);

  if (abs >= 1e12) return `${sign}${sym}${(abs / 1e12).toFixed(digits)}T`;
  if (abs >= 1e9) return `${sign}${sym}${(abs / 1e9).toFixed(digits)}B`;
  if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(digits)}M`;

  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${sign}${sym}${formatted}`;
}

/** Formats stock share prices cleanly with comma separators (e.g. ₹1,330.00 or $234.50). */
export function formatStockPrice(
  value: number | null | undefined,
  currency?: string | null,
  digits = 2,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const sym = currencySymbol(currency);
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${sign}${sym}${formatted}`;
}

export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatPercent(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const mins = Math.floor((Date.now() - then) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

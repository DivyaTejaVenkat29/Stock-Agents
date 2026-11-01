"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Upload,
  Clipboard,
  CheckCircle2,
  AlertCircle,
  FileText,
  Sparkles,
  ArrowRight,
  Wallet,
  ShieldCheck,
} from "lucide-react";
import { PortfolioHoldingInput } from "@/lib/types";
import { parseBrokerData, BrokerParseResult } from "@/lib/brokerParser";
import { formatMoney, formatNumber } from "@/lib/format";
import { USER_ZERODHA_PORTFOLIO } from "@/app/portfolio-research/page";

interface BrokerImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (holdings: PortfolioHoldingInput[], formatName: string) => void;
}

const SAMPLE_KITE_CLIPBOARD = `Total investment
3,51,479.17
Current value
4,11,884.14
Instrument
Qty.
Avg. cost
LTP
[BEML](https://kite.zerodha.com/)
36
1,808.80
1,962.30
[GESHIP](https://kite.zerodha.com/)
60
1,151.03
1,530.60
[GMDCLTD](https://kite.zerodha.com/)
T1: 10 20
540.13
487.80
[HFCL-BE](https://kite.zerodha.com/)
372
85.74
238.36
[SUZLON](https://kite.zerodha.com/)
1,365
57.26
58.40`;

export default function BrokerImportModal({
  isOpen,
  onClose,
  onImport,
}: BrokerImportModalProps) {
  const [rawText, setRawText] = useState("");
  const [parseResult, setParseResult] = useState<BrokerParseResult | null>(null);
  const [activeTab, setActiveTab] = useState<"paste" | "upload">("paste");

  useEffect(() => {
    if (rawText.trim().length > 0) {
      const res = parseBrokerData(rawText);
      setParseResult(res);
    } else {
      setParseResult(null);
    }
  }, [rawText]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        setRawText(text);
        setActiveTab("paste");
      }
    };
    reader.readAsText(file);
  };

  const handleApply = () => {
    if (parseResult && parseResult.holdings.length > 0) {
      onImport(parseResult.holdings, parseResult.detectedFormat);
      onClose();
    }
  };

  const handleLoadSample = () => {
    setRawText(SAMPLE_KITE_CLIPBOARD);
  };

  const handleLoadRealZerodha = () => {
    onImport(USER_ZERODHA_PORTFOLIO, "My Real Zerodha Kite Portfolio (13 stocks)");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-3xl rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-5 animate-in fade-in-50 zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-400">
              <Clipboard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                <span>Import Broker Holdings & Statements</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Universal Parser
                </span>
              </h2>
              <p className="text-xs text-muted-foreground">
                Paste copied text from Kite, Groww, Angel One, or upload any broker CSV / TSV file.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Supported Brokers Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span className="text-[11px] font-semibold text-muted-foreground">Supported Sources:</span>
          {["Zerodha Kite", "Groww", "Angel One", "Upstox", "ICICI Direct", "Excel / CSV / TSV"].map((b) => (
            <span
              key={b}
              className="text-[10px] font-mono px-2 py-0.5 rounded bg-muted/60 text-muted-foreground border border-border/50"
            >
              {b}
            </span>
          ))}
        </div>

        {/* Action Tabs / Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab("paste")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "paste"
                  ? "bg-teal-500/20 text-teal-300 border border-teal-500/40"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              Paste Text / Clipboard
            </button>
            <label className="cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted flex items-center gap-1.5 transition-all">
              <Upload className="h-3.5 w-3.5" />
              <span>Choose CSV / TSV File</span>
              <input
                type="file"
                accept=".csv,.tsv,.txt"
                className="hidden"
                onChange={handleFileUpload}
              />
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleLoadRealZerodha}
              className="text-[11px] font-bold text-teal-400 hover:text-teal-300 flex items-center gap-1 bg-teal-500/10 hover:bg-teal-500/20 px-2.5 py-1 rounded-md border border-teal-500/30 transition-all"
            >
              <Wallet className="h-3 w-3" />
              <span>Use My Real Zerodha (₹4.12L)</span>
            </button>
            <button
              onClick={handleLoadSample}
              className="text-[11px] font-medium text-muted-foreground hover:text-foreground underline decoration-muted-foreground/40 underline-offset-2"
            >
              Paste Sample
            </button>
          </div>
        </div>

        {/* Input Text Area */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label className="font-semibold text-foreground flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-teal-400" />
              <span>Broker Holdings Raw Data:</span>
            </label>
            {parseResult && parseResult.holdings.length > 0 && (
              <span className="text-[11px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                ✓ {parseResult.holdings.length} stocks detected ({parseResult.detectedFormat})
              </span>
            )}
          </div>
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={7}
            placeholder={`Paste your holdings text directly from Zerodha Kite, Groww, or Angel One...

Example Kite Web Copy:
[BEML](https://kite.zerodha.com/)
36
1,808.80
1,962.30

Or CSV format:
Instrument,Qty.,Avg. cost,LTP
BEML,36,1808.80,1962.30`}
            className="w-full rounded-xl border border-border bg-background/80 p-3 text-xs font-mono text-foreground placeholder:text-muted-foreground/60 focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        </div>

        {/* Live Detected Holdings Table Preview */}
        {parseResult && parseResult.holdings.length > 0 && (
          <div className="space-y-2 max-h-56 overflow-y-auto rounded-xl border border-border bg-muted/20 p-3">
            <div className="flex items-center justify-between text-xs pb-1 border-b border-border/50">
              <span className="font-bold text-foreground">
                Parsed Holdings Preview ({parseResult.holdings.length} stocks):
              </span>
              <span className="text-[11px] text-muted-foreground font-mono">
                Total Est. Invested: ₹
                {formatNumber(
                  parseResult.holdings.reduce(
                    (acc, h) => acc + h.buy_price * h.quantity,
                    0
                  )
                )}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="text-muted-foreground border-b border-border/40">
                    <th className="py-1 px-2">Ticker Symbol</th>
                    <th className="py-1 px-2 text-right">Quantity</th>
                    <th className="py-1 px-2 text-right">Avg Buy Price</th>
                    <th className="py-1 px-2 text-right">Invested Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {parseResult.holdings.slice(0, 15).map((h, i) => (
                    <tr key={i} className="hover:bg-muted/30">
                      <td className="py-1 px-2 font-bold text-teal-300">{h.symbol}</td>
                      <td className="py-1 px-2 text-right text-foreground">{h.quantity}</td>
                      <td className="py-1 px-2 text-right text-foreground">₹{h.buy_price.toFixed(2)}</td>
                      <td className="py-1 px-2 text-right font-medium text-emerald-400">
                        ₹{formatNumber(h.buy_price * h.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {parseResult.holdings.length > 15 && (
              <div className="text-[10px] text-center text-muted-foreground pt-1">
                + {parseResult.holdings.length - 15} more holdings detected
              </div>
            )}
          </div>
        )}

        {/* Error Notice */}
        {parseResult?.error && rawText.trim().length > 10 && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{parseResult.error}</p>
              <p className="text-[11px] opacity-80 mt-0.5">
                Tip: If copying from Kite, simply select all rows on the Kite Holdings screen and press Ctrl+C, then paste here!
              </p>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-border pt-4">
          <button
            onClick={() => setRawText("")}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Clear Text
          </button>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition-all"
            >
              Cancel
            </button>
            <button
              onClick={handleApply}
              disabled={!parseResult || parseResult.holdings.length === 0}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition-all flex items-center gap-1.5 shadow-md ${
                parseResult && parseResult.holdings.length > 0
                  ? "bg-teal-500 hover:bg-teal-400 text-slate-950 font-black cursor-pointer"
                  : "bg-muted text-muted-foreground cursor-not-allowed opacity-50"
              }`}
            >
              <span>Load into Portfolio Scanner</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

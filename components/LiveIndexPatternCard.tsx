"use client";

import { useEffect, useState, useTransition } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Crosshair,
  Flame,
  HelpCircle,
  Layers,
  LineChart,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import type { IndexTradeOrder } from "@/lib/types";
import { fetchIndexPatterns, forceScanIndexPatterns, clearActiveIndexPattern } from "@/lib/api";

export default function LiveIndexPatternCard() {
  const [orders, setOrders] = useState<IndexTradeOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [selectedTab, setSelectedTab] = useState<string>("ALL");
  const [timeframe, setTimeframe] = useState<"15m" | "5m" | "1h" | "multi">("15m");

  const loadData = async (force = false, targetTf?: "15m" | "5m" | "1h" | "multi") => {
    const tf = targetTf || timeframe;
    try {
      if (force) setIsScanning(true);
      else setLoading(true);
      setError(null);
      const data = force ? await forceScanIndexPatterns(tf) : await fetchIndexPatterns(tf);
      setOrders(data);
      setLastUpdated(new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST");
    } catch (err: any) {
      setError(err?.message || "Failed to load index pattern intelligence");
    } finally {
      setLoading(false);
      setIsScanning(false);
    }
  };

  const handleClearTrade = async (indexName: string) => {
    try {
      setIsScanning(true);
      await clearActiveIndexPattern(indexName, timeframe);
      await loadData(true, timeframe);
    } catch (err: any) {
      setError(err?.message || "Failed to clear active trade setup");
    } finally {
      setIsScanning(false);
    }
  };

  useEffect(() => {
    loadData(false, timeframe);
    // Auto-refresh every 60 seconds during live market
    const interval = setInterval(() => {
      loadData(false, timeframe);
    }, 60000);
    return () => clearInterval(interval);
  }, [timeframe]);

  const handleTimeframeChange = (newTf: "15m" | "5m" | "1h" | "multi") => {
    setTimeframe(newTf);
    loadData(true, newTf);
  };

  const filteredOrders =
    selectedTab === "ALL"
      ? orders
      : orders.filter((o) => o.index.toUpperCase().includes(selectedTab));

  const activeOrdersCount = orders.filter((o) => o.status === "ACTIVE_SETUP").length;

  return (
    <section aria-label="High-Conviction Index Pattern Engine" className="rounded-xl border border-line bg-surface-1 p-5 shadow-lg space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line/60 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-cyan-400 animate-pulse" />
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <Crosshair className="h-5 w-5 text-cyan-400" />
              High-Conviction Index Pattern & Order Execution Engine
            </h2>
            <span className="rounded-full bg-cyan-500/10 border border-cyan-500/30 px-2.5 py-0.5 text-[11px] font-mono font-medium text-cyan-300">
              Zero Noise Gate
            </span>
          </div>
          <p className="text-xs text-muted">
            Multi-timeframe mathematical breakout-retest, liquidity trap & statistical VWAP scanner for Nifty 50, Bank Nifty & Sensex.
            <span className="text-cyan-300 font-medium ml-1">Trades only fire when mathematical confluence &ge; 1:2.0 R:R exists.</span>
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {lastUpdated && (
            <span className="text-[11px] font-mono text-muted hidden md:inline-flex items-center gap-1">
              <Clock className="h-3 w-3" /> {lastUpdated}
            </span>
          )}
          <button
            onClick={() => loadData(true, timeframe)}
            disabled={isScanning || loading}
            className="flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-surface-3 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
          >
            <RotateCw className={`h-3.5 w-3.5 text-cyan-400 ${isScanning ? "animate-spin" : ""}`} />
            {isScanning ? "Scanning Live Ticks..." : "Scan Indices Now"}
          </button>
        </div>
      </div>

      {/* Timeframe Selector & Index Selector Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-line/40 pb-3">
        {/* Timeframe selector */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-semibold text-muted flex items-center gap-1 mr-1">
            <Layers className="h-3.5 w-3.5 text-cyan-400" /> Timeframe Interval:
          </span>
          {[
            { id: "15m", label: "15m Institutional (Standard)", badge: "Recommended" },
            { id: "multi", label: "⚡ Multi-Timeframe (15m + 5m)", badge: "Highest Edge" },
            { id: "5m", label: "5m Scalp", badge: "Trigger" },
            { id: "1h", label: "1h Swing Levels", badge: "Structure" },
          ].map((tfOption) => (
            <button
              key={tfOption.id}
              onClick={() => handleTimeframeChange(tfOption.id as any)}
              disabled={isScanning}
              className={`rounded-lg px-2.5 py-1 text-xs font-mono font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                timeframe === tfOption.id
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-xs"
                  : "bg-surface-2/60 text-secondary hover:text-foreground hover:bg-surface-2 border border-line"
              }`}
            >
              <span>{tfOption.label}</span>
              <span
                className={`text-[9px] px-1 py-0.2 rounded font-sans uppercase ${
                  timeframe === tfOption.id
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "bg-surface-1 text-muted"
                }`}
              >
                {tfOption.badge}
              </span>
            </button>
          ))}
        </div>

        {/* Index filter pills */}
        <div className="flex items-center gap-1 self-start md:self-auto">
          {["ALL", "NIFTY 50", "BANK NIFTY", "SENSEX"].map((tab) => (
            <button
              key={tab}
              onClick={() => setSelectedTab(tab)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-mono font-semibold transition-all cursor-pointer ${
                selectedTab === tab
                  ? "bg-surface-3 text-foreground border border-line font-bold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Philosophy Banner */}
      <div className="rounded-lg border border-line/60 bg-surface-2/40 px-3.5 py-2.5 flex items-center justify-between text-xs text-secondary gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            <strong className="text-foreground">Capital Preservation Rule:</strong> No forced trades on choppy sideways days. If market is in low-volume chop, engine remains in <code className="text-amber-300 bg-surface-1 px-1.5 py-0.5 rounded">NO_TRADE_ZONE</code> to prevent theta decay.
          </span>
        </div>
        <div className="shrink-0 text-right font-mono font-semibold text-[11px]">
          {activeOrdersCount > 0 ? (
            <span className="text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
              {activeOrdersCount} Confirmed Setup{activeOrdersCount > 1 ? "s" : ""}
            </span>
          ) : (
            <span className="text-muted bg-surface-1 px-2 py-0.5 rounded border border-line">
              0 Setups (Noise Protected)
            </span>
          )}
        </div>
      </div>


      {/* Content Grid */}
      {loading && orders.length === 0 ? (
        <div className="py-12 text-center space-y-3">
          <Activity className="h-8 w-8 text-cyan-400 animate-spin mx-auto" />
          <p className="text-xs text-muted font-mono">Running mathematical pattern algorithms on live index tick streams...</p>
        </div>
      ) : error ? (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="py-8 text-center text-xs text-muted font-mono">
          No index data found for the selected view.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {filteredOrders.map((order, idx) => {
            const isActive = order.status === "ACTIVE_SETUP";
            const isCall = order.direction.includes("CALL");
            const isPut = order.direction.includes("PUT");

            return (
              <motion.div
                key={order.index}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.05 }}
                className={`rounded-xl border transition-all flex flex-col justify-between overflow-hidden ${
                  isActive
                    ? isCall
                      ? "border-emerald-500/40 bg-gradient-to-b from-emerald-950/20 to-surface-1 shadow-md shadow-emerald-500/5"
                      : "border-rose-500/40 bg-gradient-to-b from-rose-950/20 to-surface-1 shadow-md shadow-rose-500/5"
                    : "border-line bg-surface-2/30 opacity-90 hover:opacity-100"
                }`}
              >
                {/* Card Header */}
                <div className="p-4 space-y-3 border-b border-line/50">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-0.5">
                        <span className="text-[10px] font-mono text-muted uppercase tracking-wider">
                          {order.symbol} • {order.timeframe}
                        </span>
                        {order.formed_time && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-mono font-medium text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/25">
                            <Clock className="h-3 w-3 text-cyan-400" />
                            Formed: {order.formed_time}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-foreground font-sans flex items-center gap-1.5">
                        {order.index}
                      </h3>
                    </div>

                    <div className="text-right">
                      <div className="text-base font-bold font-mono text-foreground">
                        ₹{order.spot_price.toLocaleString("en-IN", { minimumFractionDigits: 1 })}
                      </div>
                      <span
                        className={`inline-block text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${
                          isActive
                            ? isCall
                              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                              : "bg-rose-500/20 text-rose-300 border-rose-500/30"
                            : "bg-surface-2 text-muted border-line"
                        }`}
                      >
                        {isActive ? (isCall ? "CALL BUY (CE)" : "PUT BUY (PE)") : "NO TRADE"}
                      </span>
                    </div>
                  </div>

                  {/* Pattern Status Badge */}
                  <div className="rounded-lg bg-surface-1/90 border border-line/60 p-2.5 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] text-muted uppercase font-sans">Detected Structure</div>
                      <div className="text-xs font-semibold text-foreground font-mono mt-0.5">
                        {order.pattern_name}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-muted uppercase font-sans">Confidence</div>
                      <div
                        className={`text-xs font-bold font-mono ${
                          order.confidence_pct >= 75 ? "text-emerald-400" : "text-muted"
                        }`}
                      >
                        {order.confidence_pct.toFixed(0)}%
                      </div>
                    </div>
                  </div>

                  {/* Strategy Profile & Holding Duration */}
                  <div className="flex items-center justify-between text-[11px] pt-1">
                    <div className="flex items-center gap-1.5 text-foreground font-semibold">
                      <Zap className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      <span>{order.strategy_type || "Institutional Strategy"}</span>
                    </div>
                    {order.holding_period && (
                      <div className="text-[10px] font-mono text-muted bg-surface-2 px-2 py-0.5 rounded border border-line">
                        Hold: {order.holding_period}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Body - Execution Matrix */}
                <div className="p-4 space-y-3.5 flex-1">
                  {isActive ? (
                    <div className="space-y-3">
                      {/* Lifecycle Status Banner */}
                      {order.lifecycle_status === "TARGET_2_HIT" && (
                        <div className="rounded-lg bg-emerald-500/20 border border-emerald-500/40 p-2 text-xs font-mono text-emerald-300 font-bold flex items-center justify-between">
                          <span className="flex items-center gap-1.5"><Sparkles className="h-4 w-4 text-emerald-400 shrink-0" /> Target 2 Reached (+{order.reward_points} pts)!</span>
                          <button onClick={() => handleClearTrade(order.index)} className="text-[10px] bg-emerald-500/30 hover:bg-emerald-500/50 px-2 py-0.5 rounded cursor-pointer">Clear</button>
                        </div>
                      )}
                      {order.lifecycle_status === "TARGET_1_HIT" && (
                        <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 p-2 text-xs font-mono text-emerald-300 font-bold flex items-center justify-between">
                          <span className="flex items-center gap-1.5"><Target className="h-4 w-4 text-emerald-400 shrink-0" /> Target 1 Hit! SL Trailed to Breakeven ({order.entry_price})</span>
                          <span className="text-[10px] text-cyan-300 font-normal">Target 2 Active</span>
                        </div>
                      )}

                      {/* Live Move / PnL Points */}
                      {order.pnl_points !== undefined && order.pnl_points !== 0 && (
                        <div className={`rounded-md p-2 flex items-center justify-between text-xs font-mono font-bold ${
                          order.pnl_points > 0
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                        }`}>
                          <span className="flex items-center gap-1">
                            {order.pnl_points > 0 ? <TrendingUp className="h-3.5 w-3.5 text-emerald-400" /> : <TrendingDown className="h-3.5 w-3.5 text-rose-400" />}
                            Live Move from Entry:
                          </span>
                          <span className="text-sm">{order.pnl_points > 0 ? `+${order.pnl_points}` : order.pnl_points} pts</span>
                        </div>
                      )}

                      {/* Strike Recommendation */}
                      <div className="rounded-md border border-line bg-surface-1 p-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted">Recommended Strike:</span>
                          <span className="text-xs font-mono font-bold text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/30">
                            {order.recommended_strike}
                          </span>
                        </div>
                        <button
                          onClick={() => handleClearTrade(order.index)}
                          title="Dismiss this trade setup to scan fresh"
                          className="text-[10px] font-mono text-muted hover:text-foreground hover:bg-surface-2 px-1.5 py-0.5 rounded border border-line/60 cursor-pointer transition-colors"
                        >
                          Clear Trade
                        </button>
                      </div>

                      {/* Entry & Risk-Reward Matrix */}
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded bg-surface-1 p-2 border border-line">
                          <span className="text-[10px] text-muted uppercase">Entry Price</span>
                          <div className="text-xs font-bold font-mono text-foreground mt-0.5">
                            {order.entry_price}
                          </div>
                        </div>

                        <div className="rounded bg-rose-500/10 p-2 border border-rose-500/20">
                          <span className="text-[10px] text-rose-300 uppercase">Stop Loss</span>
                          <div className="text-xs font-bold font-mono text-rose-300 mt-0.5">
                            {order.stop_loss}
                          </div>
                        </div>

                        <div className="rounded bg-emerald-500/10 p-2 border border-emerald-500/20">
                          <span className="text-[10px] text-emerald-300 uppercase">Target 1</span>
                          <div className="text-xs font-bold font-mono text-emerald-300 mt-0.5">
                            {order.target_1}
                          </div>
                        </div>
                      </div>

                      {/* When to Place - Exact Condition */}
                      <div className="rounded bg-surface-2 p-2.5 border border-line/60 space-y-1">
                        <span className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1">
                          <Zap className="h-3 w-3 text-amber-400" /> When to Place Order:
                        </span>
                        <p className="text-xs text-foreground font-mono leading-relaxed">
                          {order.entry_condition}
                        </p>
                      </div>

                      {/* R:R and Points */}
                      <div className="flex items-center justify-between text-xs font-mono pt-1 text-muted">
                        <span>Risk: -{order.risk_points} pts</span>
                        <span className="text-emerald-400 font-semibold">R:R {order.risk_reward_ratio}</span>
                        <span>Reward: +{order.reward_points} pts</span>
                      </div>
                    </div>
                  ) : (
                    <div className="py-4 text-center space-y-2">
                      <div className="h-10 w-10 rounded-full bg-surface-2 border border-line flex items-center justify-center mx-auto text-muted">
                        <ShieldCheck className="h-5 w-5 text-emerald-400" />
                      </div>
                      <div className="text-xs font-semibold text-foreground">
                        Capital Protected (No Trade Zone)
                      </div>
                      <p className="text-xs text-muted leading-relaxed px-2">
                        {order.entry_condition}
                      </p>
                      {order.invalidation_reason && (
                        <div className="text-[11px] font-mono text-amber-400/90 bg-amber-500/10 p-2 rounded border border-amber-500/20 mt-2 text-left">
                          ℹ️ {order.invalidation_reason}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Confluences List */}
                  {order.confluence_factors && order.confluence_factors.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-line/40">
                      <span className="text-[10px] font-bold text-muted uppercase tracking-wider">
                        Math & Volume Confluences:
                      </span>
                      <ul className="space-y-1">
                        {order.confluence_factors.map((cf, cIdx) => (
                          <li key={cIdx} className="text-[11px] text-secondary flex items-start gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0 mt-0.5" />
                            <span>{cf}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Card Footer */}
                <div className="p-3 bg-surface-2/60 border-t border-line/40 flex items-center justify-between text-[11px] font-mono text-muted flex-wrap gap-2">
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3 w-3 text-cyan-400" />
                    <span>Candle: <strong className="text-foreground">{order.formed_time || "Live"}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span>Target Duration: <strong className="text-secondary">{order.holding_period || "Intraday"}</strong></span>
                    <span className="text-foreground font-semibold bg-surface-1 px-1.5 py-0.5 rounded border border-line">1 Lot Max</span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </section>
  );
}

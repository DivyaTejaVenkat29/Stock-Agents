"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe,
  BarChart3,
  Flame,
  ShieldAlert,
  Zap,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Info,
  Volume2,
  VolumeX,
  Play,
  RotateCcw,
} from "lucide-react";
import { deskAudio } from "@/lib/audio-alerts";

export interface AgentNode {
  id: string;
  name: string;
  role: string;
  category: "macro" | "fundamental" | "sentiment" | "risk" | "execution";
  status: "idle" | "evaluating" | "approved" | "vetoed";
  confidence: number;
  lastThought: string;
  details: {
    inputs: string[];
    models: string;
    metrics: Record<string, string | number>;
  };
}

const DEFAULT_AGENTS: AgentNode[] = [
  {
    id: "macro",
    name: "Macro Regime Agent",
    role: "Global & Domestic Liquidity, RBI Rate Trajectory & VIX Regime",
    category: "macro",
    status: "approved",
    confidence: 84,
    lastThought:
      "India VIX at 13.8 (Normal Regime). FII net flows neutral, DII domestic SIP liquidity robust (+₹24,500 Cr/mo). Macro backdrop favorable for high-beta midcaps.",
    details: {
      inputs: ["India VIX (13.8)", "USD/INR (83.95)", "Brent Crude ($74.20)", "US 10Y Yield (4.02%)"],
      models: "Regime Clustering + Macro Elasticity Engine",
      metrics: {
        "Market State": "Risk-On Neutral",
        "Volatility Bias": "Low Volatility Regime",
        "Sector Inflows": "Capital Goods, Defense, Power",
      },
    },
  },
  {
    id: "fundamental",
    name: "Fundamental Screener Agent",
    role: "ROCE > 20%, Low Debt/Equity, Earnings Revisions & PEG Multiple",
    category: "fundamental",
    status: "approved",
    confidence: 91,
    lastThought:
      "Order backlog to TTM sales ratio exceeds 2.8x. Average ROCE 27.4%, debt-to-equity 0.18x. Intrinsic cash flow yields comfortable 18% margin of safety.",
    details: {
      inputs: ["Quarterly P&L Statements", "Balance Sheet Leverage", "Working Capital Days", "Concall Notes"],
      models: "DCF Multi-Stage + Piotroski F-Score Filter",
      metrics: {
        "Piotroski Score": "8 / 9 (Super Strong)",
        "Avg ROCE": "27.4%",
        "Median D/E": "0.18x",
      },
    },
  },
  {
    id: "sentiment",
    name: "Sentiment & News Agent",
    role: "FinBERT Transformer, Google News RSS & Broker Consensus Shifts",
    category: "sentiment",
    status: "approved",
    confidence: 78,
    lastThought:
      "Positive news volume ratio at 82%. Zero forensic or promoter pledge flags detected across filings in past 30 days. Institutional target upgrades dominating.",
    details: {
      inputs: ["Google News Feeds", "SEBI Disclosures", "Institutional Brokerage Upgrades", "Twitter FinTwit Alpha"],
      models: "FinBERT Financial Transformer + NER Entity Tagger",
      metrics: {
        "Sentiment Score": "+0.78 (Strong Positive)",
        "Forensic Flags": "0 Detected",
        "Analyst Consensus": "88% Buy Rating",
      },
    },
  },
  {
    id: "risk",
    name: "Master Risk Manager",
    role: "Portfolio VaR Limit, Max Drawdown Guard, Circuit Breaker & Sizing",
    category: "risk",
    status: "approved",
    confidence: 96,
    lastThought:
      "Max single stock allocation capped at 8.0%. Portfolio Value at Risk (VaR 99%) well within 2.1% daily threshold. Risk approval granted for staggered tranche execution.",
    details: {
      inputs: ["Covariance Matrix", "99% Parametric VaR", "Daily Liquidity Depth", "Sector Exposure Limits"],
      models: "Kelly Criterion Sizing + Historical Simulation VaR",
      metrics: {
        "Max Allocation": "8.0% per instrument",
        "Daily VaR (99%)": "1.84% (Limit: 2.50%)",
        "Stop Loss Cutoff": "-4.5% Hard Stop",
      },
    },
  },
  {
    id: "execution",
    name: "Broker Execution Engine",
    role: "Smart Order Routing (TWAP/VWAP), Slippage Minimizer & Paper Broker",
    category: "execution",
    status: "approved",
    confidence: 98,
    lastThought:
      "Order routed across 4 tranches to prevent market impact. Execution price achieved within 0.08% of benchmark VWAP. Paper ledger updated with zero slippage penalty.",
    details: {
      inputs: ["NSE L2 Order Book Depth", "Tick-by-tick Spread", "Historical Volume Profile", "Paper Balance"],
      models: "Adaptive TWAP / Volume Inline Slicer",
      metrics: {
        "Routing Engine": "Paper Zerodha/NSE Simulator",
        "Slippage Efficiency": "99.92%",
        "Execution Status": "Tranche 1 & 2 Filled",
      },
    },
  },
];

export function AgentCollaborationGraph() {
  const [agents, setAgents] = useState<AgentNode[]>(DEFAULT_AGENTS);
  const [selectedAgent, setSelectedAgent] = useState<AgentNode | null>(DEFAULT_AGENTS[0]);
  const [isSimulating, setIsSimulating] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const toggleSound = () => {
    const nextState = !soundEnabled;
    setSoundEnabled(nextState);
    deskAudio.setMuted(!nextState);
    if (nextState) {
      deskAudio.playExecutionChime();
    }
  };

  const runSimulation = () => {
    setIsSimulating(true);
    deskAudio.playExecutionChime();

    // Trigger sequential evaluation animation
    const steps = ["macro", "fundamental", "sentiment", "risk", "execution"];
    steps.forEach((stepId, idx) => {
      setTimeout(() => {
        setAgents((prev) =>
          prev.map((ag) => (ag.id === stepId ? { ...ag, status: "evaluating" } : ag))
        );
      }, idx * 400);

      setTimeout(() => {
        setAgents((prev) =>
          prev.map((ag) => (ag.id === stepId ? { ...ag, status: "approved" } : ag))
        );
        if (idx === steps.length - 1) {
          setIsSimulating(false);
          deskAudio.playExecutionChime();
        }
      }, idx * 400 + 350);
    });
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xl relative overflow-hidden">
      {/* Background ambient grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f293710_1px,transparent_1px),linear-gradient(to_bottom,#1f293710_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />

      {/* Top Header Bar */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/80">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Activity className="h-4 w-4 animate-pulse" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                <span>Autonomous Multi-Agent Collaboration Graph</span>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  LIVE PIPELINE
                </span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Real-time agent decision flow: Macro regime screening ➔ Fundamental scoring ➔ Sentiment parsing ➔ Risk gate ➔ Execution
              </p>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={toggleSound}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              soundEnabled
                ? "bg-muted text-foreground border-border hover:border-emerald-500/50"
                : "bg-muted/40 text-muted-foreground border-border/50 line-through"
            }`}
            title="Toggle Desk Audio Chimes"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>Audio On</span>
              </>
            ) : (
              <>
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                <span>Audio Muted</span>
              </>
            )}
          </button>

          <button
            onClick={runSimulation}
            disabled={isSimulating}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all shadow-md shadow-emerald-500/20 disabled:opacity-50 cursor-pointer"
          >
            {isSimulating ? (
              <>
                <RotateCcw className="h-3.5 w-3.5 animate-spin" />
                <span>Evaluating Pipeline...</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Trigger Agent Cycle</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Interactive Graph Canvas */}
      <div className="relative z-10 mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Interactive Node Chain (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          {agents.map((agent, index) => {
            const isSelected = selectedAgent?.id === agent.id;
            const isLast = index === agents.length - 1;

            return (
              <div key={agent.id} className="relative">
                {/* Node Card */}
                <motion.div
                  whileHover={{ scale: 1.01 }}
                  onClick={() => setSelectedAgent(agent)}
                  className={`cursor-pointer rounded-xl border p-4 transition-all ${
                    isSelected
                      ? "border-emerald-500/70 bg-emerald-500/5 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500/40"
                      : "border-border bg-card/90 hover:border-border/80 hover:bg-muted/20"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`h-9 w-9 rounded-lg flex items-center justify-center font-bold text-sm ${
                          agent.category === "macro"
                            ? "bg-blue-500/15 text-blue-400 border border-blue-500/30"
                            : agent.category === "fundamental"
                            ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                            : agent.category === "sentiment"
                            ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                            : agent.category === "risk"
                            ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                            : "bg-purple-500/15 text-purple-400 border border-purple-500/30"
                        }`}
                      >
                        {agent.category === "macro" && <Globe className="h-4 w-4" />}
                        {agent.category === "fundamental" && <BarChart3 className="h-4 w-4" />}
                        {agent.category === "sentiment" && <Flame className="h-4 w-4" />}
                        {agent.category === "risk" && <ShieldAlert className="h-4 w-4" />}
                        {agent.category === "execution" && <Zap className="h-4 w-4" />}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-foreground">{agent.name}</h4>
                          <span
                            className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded border ${
                              agent.status === "evaluating"
                                ? "bg-amber-500/15 text-amber-400 border-amber-500/30 animate-pulse"
                                : agent.status === "approved"
                                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                            }`}
                          >
                            {agent.status.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                          {agent.role}
                        </p>
                      </div>
                    </div>

                    {/* Confidence Meter */}
                    <div className="text-right">
                      <div className="text-[10px] font-mono text-muted-foreground uppercase">Confidence</div>
                      <div className="text-xs font-mono font-bold text-foreground mt-0.5 flex items-center gap-1 justify-end">
                        <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                        <span>{agent.confidence}%</span>
                      </div>
                    </div>
                  </div>

                  {/* Thought Preview */}
                  <div className="mt-2.5 rounded-lg bg-background/60 border border-border/50 p-2.5 text-xs text-muted-foreground font-mono leading-relaxed">
                    <span className="text-emerald-400 font-semibold mr-1.5">thought:</span>
                    {agent.lastThought}
                  </div>
                </motion.div>

                {/* Animated Connecting Line / Cable to next node */}
                {!isLast && (
                  <div className="flex justify-center my-1">
                    <div className="w-0.5 h-4 bg-gradient-to-b from-emerald-500/60 to-border" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: Selected Node Inspect Terminal (5 Cols) */}
        <div className="lg:col-span-5">
          <AnimatePresence mode="wait">
            {selectedAgent && (
              <motion.div
                key={selectedAgent.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-lg sticky top-20"
              >
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-center gap-2">
                    <Info className="h-4 w-4 text-emerald-400" />
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                      Node Telemetry & Weights
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    ID: {selectedAgent.id}
                  </span>
                </div>

                <div>
                  <h4 className="text-base font-bold text-foreground">{selectedAgent.name}</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">{selectedAgent.role}</p>
                </div>

                {/* Model Engine */}
                <div className="rounded-lg bg-muted/30 border border-border p-3 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-muted-foreground block font-bold">
                    Inference & Rule Engine
                  </span>
                  <p className="text-xs font-mono font-semibold text-foreground">
                    {selectedAgent.details.models}
                  </p>
                </div>

                {/* Live Node Metrics */}
                <div className="space-y-2">
                  <span className="text-[10px] font-mono uppercase text-muted-foreground block font-bold">
                    Active Telemetry Metrics
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(selectedAgent.details.metrics).map(([label, val]) => (
                      <div
                        key={label}
                        className="rounded-lg bg-background/80 border border-border/60 p-2.5"
                      >
                        <div className="text-[10px] text-muted-foreground">{label}</div>
                        <div className="text-xs font-bold font-mono text-foreground mt-0.5 truncate">
                          {val}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Data Ingestion Pipeline Inputs */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono uppercase text-muted-foreground block font-bold">
                    Live Ingested Signals
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedAgent.details.inputs.map((inp) => (
                      <span
                        key={inp}
                        className="text-[10px] font-mono px-2 py-0.5 rounded bg-muted text-foreground border border-border/60"
                      >
                        {inp}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Audio test & trigger */}
                <div className="pt-2 border-t border-border/80 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Synthesize execution alert</span>
                  <button
                    onClick={() => deskAudio.playExecutionChime()}
                    className="px-2.5 py-1 rounded text-xs font-semibold bg-muted hover:bg-muted/80 text-foreground border border-border transition-all cursor-pointer"
                  >
                    Test Chime 🔔
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

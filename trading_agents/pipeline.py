"""Autonomous Multi-Agent Paper-Trading Pipeline Orchestrator (100% Real-Time)."""

import logging
import sys
import time
from typing import Any, Optional

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

from trading_agents.agents.agent1_news_sentiment import PreMarketSentimentAgent
from trading_agents.agents.agent2_order_execution import VirtualOrderExecutionAgent
from trading_agents.agents.agent3_market_monitor import RealTimeMarketMonitorAgent
from trading_agents.agents.agent4_post_market import PostMarketEvaluationAgent
from trading_agents.agents.agent5_ipo_analyzer import IPOAnalyzerAgent
from trading_agents.database import init_db

logger = logging.getLogger("trading_agents.pipeline")


class MultiAgentTradingPipeline:
    """
    Central Controller for the 5 Autonomous Trading & IPO Analysis Agents (100% Real-Time Data).
    Executes live news ingestion, real-time order sizing, live tick monitoring, IPO valuation audits, & post-market evaluation.
    """

    def __init__(self):
        init_db()
        self.agent1 = PreMarketSentimentAgent()
        self.agent2 = VirtualOrderExecutionAgent()
        self.agent3 = RealTimeMarketMonitorAgent()
        self.agent4 = PostMarketEvaluationAgent()
        self.agent5 = IPOAnalyzerAgent()


    def run_pre_market_workflow(self, custom_news: Optional[list[dict[str, Any]]] = None) -> dict[str, Any]:
        """
        Execute Pre-Market Phase (08:30 AM - 09:00 AM IST):
        1. Agent 1 ingests 100% live news & computes sentiment
        2. Agent 2 computes 2:1 R:R risk sizes & logs virtual orders in MySQL
        """
        print("\n" + "=" * 70)
        print("☀️  PHASE 1 & 2: LIVE NEWS INGESTION & REAL-TIME ORDER SETUP (08:30 - 09:00 AM IST)")
        print("=" * 70)

        news_events = self.agent1.run(custom_news=custom_news)
        trades = self.agent2.run()

        return {
            "news_events_count": len(news_events),
            "orders_created_count": len(trades),
            "trades": [
                {
                    "ref": t.trade_ref,
                    "symbol": t.symbol,
                    "side": t.side,
                    "qty": t.quantity,
                    "planned_entry": t.planned_entry,
                    "sl": t.stop_loss,
                    "tp": t.take_profit,
                }
                for t in trades
            ],
        }

    def run_market_monitor_step(self) -> list[dict[str, Any]]:
        """
        Execute Real-Time Market Monitor Phase (09:15 AM - 03:30 PM IST):
        Agent 3 polls live market prices from yfinance, evaluates SL/TP triggers, and executes exits.
        """
        return self.agent3.poll_and_update()

    def run_post_market_workflow(self, target_date: Optional[str] = None) -> dict[str, Any]:
        """
        Execute Post-Market Phase (04:00 PM IST):
        Agent 4 computes P&L metrics, generates daily report, and compiles fine-tuning dataset.
        """
        print("\n" + "=" * 70)
        print("🌙  PHASE 4: POST-MARKET EVALUATION & LLM FINE-TUNING COMPILER (04:00 PM IST)")
        print("=" * 70)

        eval_result = self.agent4.run(target_date=target_date)
        return eval_result

    def run_ipo_analysis_workflow(self, custom_ipos: Optional[list[dict[str, Any]]] = None) -> dict[str, Any]:
        """
        Execute Agent 5 IPO Analyzer Phase:
        Audit upcoming & listed Indian IPOs, evaluate fundamental stats & GMP, output Apply vs Avoid decisions.
        """
        print("\n" + "=" * 70)
        print("🎯  AGENT 5: AUTONOMOUS IPO ANALYZER & PRE/POST-LISTING INVESTMENT ENGINE")
        print("=" * 70)

        records = self.agent5.run(custom_ipos=custom_ipos)
        return {
            "evaluated_ipo_count": len(records),
            "ipos": [
                {
                    "company_name": r.company_name,
                    "symbol": r.symbol,
                    "status": r.status,
                    "apply_recommendation": r.apply_recommendation,
                    "post_ipo_buy_recommendation": r.post_ipo_buy_recommendation,
                    "gmp_percentage": r.gmp_percentage,
                    "expected_listing_gain_pct": r.expected_listing_gain_pct,
                }
                for r in records
            ]
        }


    def run_full_day_simulation(self, custom_news: Optional[list[dict[str, Any]]] = None) -> dict[str, Any]:
        """
        Execute real-time pipeline across all 4 agents using 100% live market quotes:
        1. Live Real-Time News Ingestion & Sentiment (Agent 1)
        2. Live Real-Time Price Order Placement (Agent 2)
        3. Live Real-Time Market Tick Monitoring & Trigger Checks (Agent 3)
        4. Post-Market Close & Fine-Tuning Compilation (Agent 4)
        """
        print("\n" + "🚀" * 35)
        print("  AUTONOMOUS MULTI-AGENT PAPER-TRADING (100% REAL-TIME DATA)")
        print("🚀" * 35)

        # 1. Pre-Market
        pre_res = self.run_pre_market_workflow(custom_news=custom_news)

        # 2. Market Open (09:15 AM) - Live fills
        print("\n" + "-" * 70)
        print("🔔  PHASE 3: MARKET OPEN (09:15 AM IST) - EXECUTING LIVE ORDER FILLS")
        print("-" * 70)
        fill_res = self.agent3.poll_and_update()
        for f in fill_res:
            print(f"  ⚡ {f['action']}: {f['symbol']} @ ₹{f['price']:.2f}")

        # 3. Live Tick Check
        print("\n" + "-" * 70)
        print("📊  LIVE MARKET TICK & TRIGGER MONITOR (yfinance Live Feed)")
        print("-" * 70)
        updates = self.agent3.poll_and_update()
        if not updates:
            print("  ↳ Active positions monitored against live NSE quotes within SL/TP bounds.")
        for u in updates:
            pnl_str = f"₹{u.get('pnl', 0):+.2f}"
            print(f"  ↳ {u['action']} on {u['symbol']} @ ₹{u.get('exit_price', 0):.2f} (P&L: {pnl_str})")

        # 4. Post-Market Close & Fine-Tuning Compilation
        post_res = self.run_post_market_workflow()

        return {
            "pre_market": pre_res,
            "post_market": post_res,
        }

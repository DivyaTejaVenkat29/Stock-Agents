"""CLI Command Line Interface for Autonomous Multi-Agent Trading System."""

import argparse
import json
import logging
import sys
from pathlib import Path

# Add project root to sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# Safe Windows stdout encoding
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

# Auto-detect and switch to workspace virtual environment if running in outer Python without packages
import subprocess
venv_python = PROJECT_ROOT / "backend" / ".venv" / ("Scripts" if sys.platform == "win32" else "bin") / ("python.exe" if sys.platform == "win32" else "python")
if venv_python.exists() and Path(sys.executable).resolve() != venv_python.resolve():
    try:
        import sqlalchemy
    except ImportError:
        res = subprocess.run([str(venv_python), *sys.argv], cwd=str(PROJECT_ROOT))
        sys.exit(res.returncode)

from trading_agents.config import FEEDBACK_DATASET_PATH, REPORTS_DIR
from trading_agents.pipeline import MultiAgentTradingPipeline
from trading_agents.scheduler import start_scheduler

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s]: %(message)s",
)


def main():
    parser = argparse.ArgumentParser(
        description="Autonomous Multi-Agent Stock Market Paper-Trading Engine",
        formatter_class=argparse.RawTextHelpFormatter,
    )
    parser.add_argument(
        "--mode",
        choices=["pre-market", "monitor", "post-market", "ipo", "v-shape", "full-sim", "daemon", "status"],
        default="full-sim",
        help="""Execution Mode:
- pre-market  : Run Agent 1 (News Sentiment) & Agent 2 (Order Sizing & Logging)
- monitor     : Run Agent 3 (Real-Time Live Price Monitoring & SL/TP Exits)
- post-market : Run Agent 4 (Performance P&L & LLM Fine-Tuning Compiler)
- ipo         : Run Agent 5 (IPO Ingestion, Valuation & Pre/Post Listing Audit)
- v-shape     : Scan & execute real-time SAME-DAY & NEXT-DAY V-Shape Reversals via Agent 2
- full-sim    : Run complete full-day end-to-end simulation across all agents (Default)
- daemon      : Launch APScheduler background runner for daily IST automation
- status      : Check live scheduler status, next run times, and MySQL records
""",
    )
    parser.add_argument(
        "--report",
        action="store_true",
        help="Print the latest daily post-market performance report to console.",
    )
    parser.add_argument(
        "--dataset",
        action="store_true",
        help="Print summary and sample instances from the feedback fine-tuning dataset.",
    )

    args = parser.parse_args()
    pipeline = MultiAgentTradingPipeline()

    if args.report:
        report_files = sorted(REPORTS_DIR.glob("daily_report_*.md"), reverse=True)
        if report_files:
            print(f"\n📄 Latest Report ({report_files[0].name}):\n")
            print(report_files[0].read_text(encoding="utf-8"))
        else:
            print("No report files found yet. Run --mode full-sim first.")
        return

    if args.dataset:
        if FEEDBACK_DATASET_PATH.exists():
            lines = [json.loads(line) for line in FEEDBACK_DATASET_PATH.read_text(encoding="utf-8").strip().split("\n") if line]
            print(f"\n🧠 Compiled Fine-Tuning Dataset ({len(lines)} paired instances in {FEEDBACK_DATASET_PATH.name}):\n")
            for idx, item in enumerate(lines[:3]):
                print(f"[{idx + 1}] Input: {item['input'][:90]}...")
                print(f"    Action: {item['predicted_action']} (Score: {item['predicted_sentiment']:+.2f})")
                print(f"    Outcome: {item['outcome_label']} | Realized Return: {item['actual_outcome']['realized_pnl_pct']:+.2f}% | Reward: {item['reward_score']}")
                print("-" * 60)
        else:
            print("Feedback dataset not generated yet. Run --mode full-sim first.")
        return

    # Execute selected mode
    if args.mode == "pre-market":
        res = pipeline.run_pre_market_workflow()
        print(f"\n✅ Pre-market workflow complete. Created {res['orders_created_count']} virtual orders.")

    elif args.mode == "monitor":
        print("⚡ Checking live ticks and monitoring active trades...")
        res = pipeline.run_market_monitor_step()
        print(f"✅ Market monitor complete. {len(res)} position state updates.")

    elif args.mode == "post-market":
        res = pipeline.run_post_market_workflow()
        print(f"\n✅ Post-market evaluation complete.")
        print(f"   Win Rate: {res.get('win_rate_pct', 0)}% | Total P&L: ₹{res.get('net_pnl', 0):,.2f}")

    elif args.mode == "ipo":
        res = pipeline.run_ipo_analysis_workflow()
        print(f"\n✅ IPO Analyzer workflow complete. Evaluated {res['evaluated_ipo_count']} IPO candidates.")
        for item in res["ipos"]:
            print(f"   • {item['company_name']:<30} | Status: {item['status']:<8} | Apply: {item['apply_recommendation']:<24} | Post-Listing: {item['post_ipo_buy_recommendation']:<22} | GMP: +{item['gmp_percentage']}%")

    elif args.mode == "v-shape":
        print("\n" + "=" * 70)
        print("📐 AGENT 2 REAL-TIME V-SHAPE REVERSAL SCANNER & ORDER EXECUTION")
        print("   Exclusively Capturing: SAME-DAY (Intraday 5M) & NEXT-DAY (Swing MTF 3.5x)")
        print("=" * 70)
        from trading_agents.agents.agent2_order_execution import VirtualOrderExecutionAgent
        agent2 = VirtualOrderExecutionAgent()
        res = agent2.scan_and_execute_v_shapes(mode="ALL")
        print(f"\n✅ V-Shape Execution Complete:")
        print(f"   • Total Setups Detected       : {res['total_detected']}")
        print(f"   • Successfully Placed/Staged  : {res['total_orders_placed']}")
        print(f"   • Same-Day Intraday Orders    : {len([o for o in res['same_day_orders'] if o.get('success')])}")
        print(f"   • Next-Day MTF (3.5x) Orders  : {len([o for o in res['next_day_orders'] if o.get('success')])}")
        for pat in res["detected_patterns"]:
            print(f"   • [{pat['timeframe']}] {pat['symbol']:<14} | Retrace: {pat['retrace_pct']}% | Neckline: ₹{pat['neckline']} | Target: ₹{pat['target_projection']}")


    elif args.mode == "status":
        from sqlalchemy import text
        from trading_agents.database import get_engine, get_db_session, Trade, NewsEvent

        print("\n" + "=" * 65)
        print("📊 AUTONOMOUS TRADING ENGINE STATUS & DATABASE METRICS")
        print("=" * 65)

        eng = get_engine()
        with eng.connect() as conn:
            print("🗄️ MySQL Database (stock_trading_db): Connected")
            for table_name in ["news_events", "trades", "tick_logs", "agent_evaluations", "feedback_dataset"]:
                try:
                    count = conn.execute(text(f"SELECT COUNT(*) FROM `{table_name}`")).scalar()
                    print(f"   • {table_name:<20}: {count} records")
                except Exception:
                    pass

        with get_db_session() as db:
            active_trades = db.query(Trade).filter(Trade.status.in_(["PENDING", "FILLED", "HOLDING_FOR_NEXT"])).all()
            print(f"\n📈 Active Live Positions ({len(active_trades)} open):")
            if not active_trades:
                print("   (No open positions. System waiting for 08:30 AM pre-market news trigger)")
            for t in active_trades:
                entry = t.executed_entry or t.planned_entry
                print(f"   • {t.symbol:<12} | {t.side:<5} | Qty: {t.quantity:<4} | Entry: ₹{entry:.2f} | Status: {t.status} | Decision: {t.decision_action}")

        print("\n⏰ Autonomous Schedule (Asia/Kolkata):")
        print("   • 08:30 AM IST : Agent 1 (Pre-Market News Ingestion & LLM Sentiment)")
        print("   • 09:15 AM IST : Agent 2 (Live Market Order Sizing & Placement at Open)")
        print("   • 09:15 AM IST : Agent 3 (Real-Time 1-Minute Live Monitoring & Limit Protection)")
        print("   • 03:15 PM IST : Agent 3 (Intraday Forced Square-Off on Non-Carried Trades)")
        print("   • 04:00 PM IST : Agent 4 (Post-Market P&L & LLM Fine-Tuning Compiler)")
        print("=" * 65 + "\n")

    elif args.mode == "daemon":
        start_scheduler()


if __name__ == "__main__":
    main()

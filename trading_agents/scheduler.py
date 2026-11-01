"""APScheduler Automated Background Runner for Autonomous Trading Pipeline."""

import logging
from datetime import datetime
from typing import Any, Optional
try:
    from apscheduler.schedulers.background import BackgroundScheduler
    from apscheduler.schedulers.blocking import BlockingScheduler
    from apscheduler.triggers.cron import CronTrigger
    HAS_APSCHEDULER = True
except ImportError:
    BackgroundScheduler = None  # type: ignore
    BlockingScheduler = None    # type: ignore
    CronTrigger = None          # type: ignore
    HAS_APSCHEDULER = False

from trading_agents.pipeline import MultiAgentTradingPipeline

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s]: %(message)s",
)
logger = logging.getLogger("trading_agents.scheduler")

_global_bg_scheduler: Optional[BackgroundScheduler] = None
_global_pipeline: Optional[MultiAgentTradingPipeline] = None


def get_or_create_pipeline() -> MultiAgentTradingPipeline:
    global _global_pipeline
    if _global_pipeline is None:
        _global_pipeline = MultiAgentTradingPipeline()
    return _global_pipeline


def _run_intraday_pipeline(pipeline: MultiAgentTradingPipeline):
    """Run Agent 1 live news scraping, and if new actionable signals emerge before 15:00 IST, trigger Agent 2 order execution."""
    try:
        events = pipeline.agent1.run()
        from datetime import datetime, timedelta
        now_ist = datetime.utcnow() + timedelta(hours=5, minutes=30)
        ist_minutes = now_ist.hour * 60 + now_ist.minute

        # Strictly only place new orders during 09:15 to 15:00 IST
        if (9 * 60 + 15) <= ist_minutes <= (15 * 60):
            if events:
                actionable = [e for e in events if e.trade_action in ["BUY", "SHORT"] and not e.processed_for_order]
                if actionable:
                    logger.info(f"⚡ [Intraday News Trigger] Found {len(actionable)} actionable signals before 15:00 IST. Evaluating Agent 2...")
                    pipeline.agent2.run()
                    pipeline.agent3.poll_and_update()
        elif ist_minutes <= (15 * 60 + 30):
            # Between 15:00 and 15:30: Only monitor/square-off existing active positions, no new orders!
            pipeline.agent3.poll_and_update()
    except Exception as e:
        logger.error(f"Intraday news pipeline error: {e}")


def _register_agent_jobs(scheduler, pipeline: MultiAgentTradingPipeline):
    """Register the autonomous agent jobs on Indian Standard Time (IST) cron triggers with 1-hour misfire grace for laptop sleep."""
    # 1. Agent 1: Pre-Market News Ingestion at 08:30 AM IST (Mon-Fri) - 1 hour grace for laptop sleep
    scheduler.add_job(
        pipeline.agent1.run,
        trigger=CronTrigger(day_of_week="mon-fri", hour=8, minute=30, timezone="Asia/Kolkata"),
        id="agent1_pre_market_news",
        name="Agent 1: News Ingestion & Sentiment Scoring (08:30 IST)",
        misfire_grace_time=3600,
        replace_existing=True,
    )

    # 2. Agent 2: Live Market Order Placement & Sizing at 09:15 AM IST (Market Open Bell)
    scheduler.add_job(
        pipeline.agent2.run,
        trigger=CronTrigger(day_of_week="mon-fri", hour=9, minute=15, timezone="Asia/Kolkata"),
        id="agent2_order_placement",
        name="Agent 2: Live Market Order Sizing & 2:1 R:R Setup (09:15 IST)",
        misfire_grace_time=3600,
        replace_existing=True,
    )

    # 3. Agent 3: Real-Time Tick Monitor from 09:15 to 15:30 IST (every 1 min, Mon-Fri)
    scheduler.add_job(
        pipeline.agent3.poll_and_update,
        trigger=CronTrigger(
            day_of_week="mon-fri",
            hour="9-15",
            minute="*/1",
            timezone="Asia/Kolkata",
        ),
        id="agent3_market_monitor",
        name="Agent 3: Real-Time Stop-Loss & Target Exit Monitor (09:15-15:30 IST)",
        misfire_grace_time=60,
        replace_existing=True,
    )

    # 4. Agent 1: Parallel Intraday Breaking News & Sentiment Scraper every 5 minutes (09:20-15:30 IST, Mon-Fri)
    # Starts at 09:20 AM to avoid race conditions with 09:15 AM Market Open Order Placement
    scheduler.add_job(
        lambda: _run_intraday_pipeline(pipeline),
        trigger=CronTrigger(
            day_of_week="mon-fri",
            hour="9-15",
            minute="20,25,30,35,40,45,50,55,0,5,10",
            timezone="Asia/Kolkata",
        ),
        id="agent1_intraday_news",
        name="Agent 1: Parallel Intraday Breaking News Scraper (Every 5 min from 09:20 IST)",
        misfire_grace_time=120,
        replace_existing=True,
    )

    # 5. Post-Market Root-Cause Debrief Ingestion at 16:05 PM IST (Mon-Fri)
    def _ingest_post_market_debriefs_job():
        try:
            from trading_agents.scrapers.post_market_debrief_scraper import POST_MARKET_SCRAPER
            logger.info("🔍 [Scheduled Job] Ingesting Post-Market 'Why It Moved' Causal Debriefs & Stock Retrospectives...")
            POST_MARKET_SCRAPER.scrape_daily_debriefs(force_refresh=True)
        except Exception as e:
            logger.error(f"Error during scheduled post-market debrief ingestion: {e}")

    scheduler.add_job(
        _ingest_post_market_debriefs_job,
        trigger=CronTrigger(day_of_week="mon-fri", hour=16, minute=5, timezone="Asia/Kolkata"),
        id="post_market_causal_debriefs",
        name="Post-Market Causal 'Why Did It Move' Ingestion (16:05 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    # 6. Agent 4: Post-Market P&L Evaluation & DPO Dataset Compiler at 16:10 PM IST (Mon-Fri)
    scheduler.add_job(
        pipeline.agent4.run,
        trigger=CronTrigger(day_of_week="mon-fri", hour=16, minute=10, timezone="Asia/Kolkata"),
        id="agent4_post_market_eval",
        name="Agent 4: Post-Market P&L & Causal DPO Compiler (16:10 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    # 7. Agent 5: Daily IPO Analyzer & Valuation Audit at 08:00 AM IST (Mon-Fri)
    scheduler.add_job(
        pipeline.agent5.run,
        trigger=CronTrigger(day_of_week="mon-fri", hour=8, minute=0, timezone="Asia/Kolkata"),
        id="agent5_ipo_analyzer",
        name="Agent 5: IPO Ingestion & Pre/Post Listing AI Audit (08:00 IST)",
        misfire_grace_time=3600,
        replace_existing=True,
    )

    # 8. Agent 5: Daily IPO Verdict ML Model Retraining & Accuracy Audit (08:15 AM & 16:30 PM IST)
    def _train_ipo_model_job():
        try:
            from trading_agents.models.ipo_verdict_trainer import IPO_VERDICT_TRAINER
            logger.info("🧠 [Scheduled Job] Triggering Daily IPO Verdict ML Model Retraining & Accuracy Calibration...")
            IPO_VERDICT_TRAINER.train()
        except Exception as e:
            logger.error(f"Error during scheduled IPO ML model training: {e}")

    scheduler.add_job(
        _train_ipo_model_job,
        trigger=CronTrigger(day_of_week="mon-fri", hour=8, minute=15, timezone="Asia/Kolkata"),
        id="agent5_ipo_model_trainer_am",
        name="Agent 5: Morning IPO Verdict ML Model Retraining (08:15 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    scheduler.add_job(
        _train_ipo_model_job,
        trigger=CronTrigger(day_of_week="mon-fri", hour=16, minute=30, timezone="Asia/Kolkata"),
        id="agent5_ipo_model_trainer_pm",
        name="Agent 5: Post-Market IPO Verdict ML Accuracy Audit (16:30 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    # 9. Institutional Brokerage Targets & Consensus Ingestion (08:18 AM IST)
    def _ingest_brokerage_calls_job():
        try:
            from trading_agents.scrapers.brokerage_scraper import BROKERAGE_SCRAPER
            logger.info("🏛️ [Scheduled Job] Ingesting Daily Institutional Brokerage Targets & Analyst Upgrades...")
            BROKERAGE_SCRAPER.get_daily_brokerage_calls(force_refresh=True)
        except Exception as e:
            logger.error(f"Error during scheduled brokerage research ingestion: {e}")

    scheduler.add_job(
        _ingest_brokerage_calls_job,
        trigger=CronTrigger(day_of_week="mon-fri", hour=8, minute=18, timezone="Asia/Kolkata"),
        id="brokerage_targets_ingestion",
        name="Institutional Brokerage Targets & Upgrades (08:18 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    # 10. News Regime & Catalyst Price Impact Model Retraining (08:20 AM & 16:20 PM IST)
    def _train_news_regime_job():
        try:
            from trading_agents.models.news_regime_trainer import NEWS_REGIME_TRAINER
            logger.info("🧠 [Scheduled Job] Triggering News Regime & Catalyst Price Impact Model Retraining...")
            NEWS_REGIME_TRAINER.train()
        except Exception as e:
            logger.error(f"Error during scheduled News Regime ML training: {e}")

    scheduler.add_job(
        _train_news_regime_job,
        trigger=CronTrigger(day_of_week="mon-fri", hour=8, minute=20, timezone="Asia/Kolkata"),
        id="news_regime_model_trainer_am",
        name="News Regime & Catalyst Impact Model Retraining (08:20 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    scheduler.add_job(
        _train_news_regime_job,
        trigger=CronTrigger(day_of_week="mon-fri", hour=16, minute=20, timezone="Asia/Kolkata"),
        id="news_regime_model_trainer_pm",
        name="News Regime & Catalyst Impact Post-Market Audit (16:20 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    # 11. Closed-Loop Feedback Learning & Adaptation Engine (08:25 AM & 16:15 PM IST)
    def _calibrate_feedback_engine_job():
        try:
            from trading_agents.agents.feedback_engine import FeedbackLearningEngine
            logger.info("🧠 [Scheduled Job] Triggering Closed-Loop Feedback Learning & Dynamic Calibration...")
            fe = FeedbackLearningEngine()
            fe.calibrate()
        except Exception as e:
            logger.error(f"Error during scheduled Feedback Engine calibration: {e}")

    scheduler.add_job(
        _calibrate_feedback_engine_job,
        trigger=CronTrigger(day_of_week="mon-fri", hour=8, minute=25, timezone="Asia/Kolkata"),
        id="feedback_learning_engine_am",
        name="Closed-Loop Feedback Learning Calibration (08:25 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    scheduler.add_job(
        _calibrate_feedback_engine_job,
        trigger=CronTrigger(day_of_week="mon-fri", hour=16, minute=15, timezone="Asia/Kolkata"),
        id="feedback_learning_engine_pm",
        name="Closed-Loop Feedback Post-Market Adaptation (16:15 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    # 12. Autonomous Real-Time V-Shape Pattern Reversal Scanner & Order Execution
    def _run_v_shape_scanner_job(mode: str = "ALL"):
        try:
            logger.info(f"📐 [Scheduled Autonomous Job] Running V-Shape Reversal Scanner & Execution Engine (Mode: {mode})...")
            pipeline.agent2.scan_and_execute_v_shapes(mode=mode)
        except Exception as e:
            logger.error(f"Error during scheduled V-Shape scan/execution: {e}")

    # (A) Intraday Same-Day V-Shape: Scans every 15 minutes between 09:30 and 15:00 IST (Mon-Fri)
    scheduler.add_job(
        lambda: _run_v_shape_scanner_job("SAME_DAY"),
        trigger=CronTrigger(
            day_of_week="mon-fri",
            hour="9-14",
            minute="0,15,30,45",
            timezone="Asia/Kolkata",
        ),
        id="v_shape_same_day_intraday_scanner",
        name="Agent 2: Autonomous Same-Day V-Shape Scanner & Execution (Every 15m 09:30-15:00 IST)",
        misfire_grace_time=300,
        replace_existing=True,
    )

    # (B) Next-Day Swing V-Shape: Scans & Executes at 09:16 AM Market Open (Mon-Fri) for live MTF entries
    scheduler.add_job(
        lambda: _run_v_shape_scanner_job("NEXT_DAY"),
        trigger=CronTrigger(day_of_week="mon-fri", hour=9, minute=16, timezone="Asia/Kolkata"),
        id="v_shape_next_day_open_trigger",
        name="Agent 2: Next-Day MTF V-Shape Open Execution (09:16 IST)",
        misfire_grace_time=1800,
        replace_existing=True,
    )

    # (C) Post-Market Next-Day Swing V-Shape: Scans closing candles at 15:35 PM IST (Mon-Fri) to stage AMO Orders for next morning
    scheduler.add_job(
        lambda: _run_v_shape_scanner_job("NEXT_DAY"),
        trigger=CronTrigger(day_of_week="mon-fri", hour=15, minute=35, timezone="Asia/Kolkata"),
        id="v_shape_next_day_post_market_amo",
        name="Agent 2: Post-Market Next-Day MTF V-Shape AMO Staging (15:35 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    # (D) Intraday Confluence 15m Auto-Scanner during NSE Market Hours (09:15 to 15:30 IST, Mon-Fri)
    def _run_intraday_confluence_scan():
        try:
            from services.intraday_screener import run_full_market_scan
            logger.info("📡 [15m Scheduled Auto-Scan] Running automatic 15-minute market confluence scan (09:15-15:30 IST)...")
            run_full_market_scan(force=True)
        except Exception as e:
            logger.error(f"Scheduled 15m confluence screener error: {e}")

    scheduler.add_job(
        _run_intraday_confluence_scan,
        trigger=CronTrigger(
            day_of_week="mon-fri",
            hour="9-15",
            minute="0,15,30,45",
            timezone="Asia/Kolkata",
        ),
        id="intraday_confluence_15m_market_hours",
        name="Real-Time 15-Minute Confluence Auto-Scanner (09:15-15:30 IST)",
        misfire_grace_time=300,
        replace_existing=True,
    )




def start_background_scheduler() -> BackgroundScheduler:
    """
    Start the autonomous trading scheduler in a background thread.
    Ideal for embedding inside FastAPI or long-running daemons.
    """
    global _global_bg_scheduler
    if _global_bg_scheduler is not None and _global_bg_scheduler.running:
        logger.info("Background scheduler is already running.")
        return _global_bg_scheduler

    pipeline = get_or_create_pipeline()
    _global_bg_scheduler = BackgroundScheduler(timezone="Asia/Kolkata")
    _register_agent_jobs(_global_bg_scheduler, pipeline)
    _global_bg_scheduler.start()
    logger.info("🚀 [Scheduler] Autonomous Multi-Agent Trading Background Daemon started (Asia/Kolkata).")

    # Immediate Startup Catch-Up & Auto-Discovery:
    # Automatically scan for existing V-shape setups and stage orders without waiting!
    try:
        logger.info("📐 [Scheduler Startup] Automatically discovering & staging current V-shape reversal orders in background...")
        _global_bg_scheduler.add_job(
            lambda: pipeline.agent2.scan_and_execute_v_shapes(mode="ALL"),
            id="v_shape_startup_autodiscovery",
            name="Agent 2: Startup Automatic V-Shape Discovery & Staging",
            misfire_grace_time=3600,
        )
    except Exception as e:
        logger.warning(f"Startup V-shape scan scheduling error: {e}")

    # Catch-up check: If started between 08:30 and 09:00 AM IST on a weekday, run Agent 1 immediately if not already done today
    try:
        from datetime import timedelta
        now_ist = datetime.utcnow() + timedelta(hours=5, minutes=30)
        if now_ist.weekday() < 5 and (8 * 60 + 30) <= (now_ist.hour * 60 + now_ist.minute) < (9 * 60):
            logger.info("⚡ [Scheduler Catch-Up] Morning pre-market window active (08:30-09:00 IST). Triggering Agent 1 immediately.")
            _global_bg_scheduler.add_job(
                pipeline.agent1.run,
                id="agent1_catchup_job",
                name="Agent 1: Immediate Wake-up Catch-up News Ingestion",
                misfire_grace_time=300,
            )
    except Exception as e:
        logger.warning(f"Scheduler catch-up error: {e}")

    return _global_bg_scheduler


def stop_background_scheduler():
    """Gracefully shut down the background scheduler."""
    global _global_bg_scheduler
    if _global_bg_scheduler is not None and _global_bg_scheduler.running:
        _global_bg_scheduler.shutdown(wait=False)
        logger.info("🛑 [Scheduler] Autonomous Multi-Agent Trading Background Daemon stopped.")


def get_scheduler_status() -> dict[str, Any]:
    """Return status of scheduled jobs, next run times, and execution state."""
    global _global_bg_scheduler
    is_running = _global_bg_scheduler is not None and _global_bg_scheduler.running
    jobs_info = []

    if _global_bg_scheduler:
        for job in _global_bg_scheduler.get_jobs():
            next_run = job.next_run_time.isoformat() if job.next_run_time else None
            jobs_info.append({
                "id": job.id,
                "name": job.name,
                "next_run_time": next_run,
            })

    return {
        "status": "RUNNING" if is_running else "STOPPED",
        "timezone": "Asia/Kolkata",
        "active_jobs_count": len(jobs_info),
        "jobs": jobs_info,
    }


def start_scheduler():
    """Start the APScheduler as a blocking process for standalone CLI use."""
    pipeline = get_or_create_pipeline()
    scheduler = BlockingScheduler(timezone="Asia/Kolkata")
    _register_agent_jobs(scheduler, pipeline)

    print("=" * 70)
    print("🕒  APScheduler Started for Autonomous Multi-Agent Trading System")
    print("=" * 70)
    print("  [Agent 1] 08:30 AM IST : Ingest ICICI Direct / CNBC / NDTV News")
    print("  [Agent 2] 09:00 AM IST : Sizing & 2:1 R:R Virtual Orders")
    print("  [Agent 3] 09:15 - 15:30: Live 1m Tick Monitoring & SL/TP Exits")
    print("  [Agent 4] 16:00 PM IST : P&L Evaluation & Fine-Tuning Dataset")
    print("=" * 70)

    try:
        scheduler.start()
    except (KeyboardInterrupt, SystemExit):
        print("\n🛑 Scheduler gracefully stopped.")


if __name__ == "__main__":
    start_scheduler()

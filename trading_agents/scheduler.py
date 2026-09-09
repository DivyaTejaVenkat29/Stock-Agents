"""APScheduler Automated Background Runner for Autonomous Trading Pipeline."""

import logging
from datetime import datetime
from typing import Any, Optional
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger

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

    # 2. Agent 2: Virtual Order Placement & Sizing at 09:00 AM IST (Mon-Fri)
    scheduler.add_job(
        pipeline.agent2.run,
        trigger=CronTrigger(day_of_week="mon-fri", hour=9, minute=0, timezone="Asia/Kolkata"),
        id="agent2_order_placement",
        name="Agent 2: Virtual Order Sizing & 2:1 R:R Setup (09:00 IST)",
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

    # 4. Agent 1: Parallel Intraday Breaking News & Sentiment Scraper every 5 minutes (09:15-15:30 IST, Mon-Fri)
    scheduler.add_job(
        lambda: _run_intraday_pipeline(pipeline),
        trigger=CronTrigger(
            day_of_week="mon-fri",
            hour="9-15",
            minute="*/5",
            timezone="Asia/Kolkata",
        ),
        id="agent1_intraday_news",
        name="Agent 1: Parallel Intraday Breaking News Scraper (Every 5 min, 09:15-15:30 IST)",
        misfire_grace_time=120,
        replace_existing=True,
    )

    # 5. Agent 4: Post-Market P&L Evaluation at 16:00 PM IST (Mon-Fri)
    scheduler.add_job(
        pipeline.agent4.run,
        trigger=CronTrigger(day_of_week="mon-fri", hour=16, minute=0, timezone="Asia/Kolkata"),
        id="agent4_post_market_eval",
        name="Agent 4: Post-Market P&L & LLM Fine-Tuning Compiler (16:00 IST)",
        misfire_grace_time=7200,
        replace_existing=True,
    )

    # 6. Agent 5: Daily IPO Analyzer & Valuation Audit at 08:00 AM IST (Mon-Fri)
    scheduler.add_job(
        pipeline.agent5.run,
        trigger=CronTrigger(day_of_week="mon-fri", hour=8, minute=0, timezone="Asia/Kolkata"),
        id="agent5_ipo_analyzer",
        name="Agent 5: IPO Ingestion & Pre/Post Listing AI Audit (08:00 IST)",
        misfire_grace_time=3600,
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

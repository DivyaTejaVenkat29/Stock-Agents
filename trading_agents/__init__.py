"""Autonomous Multi-Agent Stock Market Paper-Trading Package."""

try:
    from trading_agents.pipeline import MultiAgentTradingPipeline
except Exception:
    MultiAgentTradingPipeline = None

try:
    from trading_agents.scheduler import start_scheduler
except Exception:
    start_scheduler = None

__all__ = ["MultiAgentTradingPipeline", "start_scheduler"]

"""SQLAlchemy Database Models for Multi-Agent Paper-Trading System."""

from datetime import datetime
from typing import Optional
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    Enum as SQLEnum,
)
from sqlalchemy.orm import declarative_base, relationship
import enum

Base = declarative_base()


class TradeSide(str, enum.Enum):
    BUY = "BUY"
    SHORT = "SHORT"


class TradeStatus(str, enum.Enum):
    PENDING = "PENDING"
    FILLED = "FILLED"
    HOLDING_FOR_NEXT = "HOLDING_FOR_NEXT"
    SOLD_OFF = "SOLD_OFF"
    CANCELLED = "CANCELLED"
    TARGET_HIT = "TARGET_HIT"
    STOP_LOSS_HIT = "STOP_LOSS_HIT"
    TRAILING_STOP_HIT = "TRAILING_STOP_HIT"
    SQUARE_OFF = "SQUARE_OFF"
    CLOSED = "CLOSED"


class SentimentConviction(str, enum.Enum):
    HIGH_POSITIVE = "HIGH_POSITIVE"
    MODERATE_POSITIVE = "MODERATE_POSITIVE"
    NEUTRAL = "NEUTRAL"
    MODERATE_NEGATIVE = "MODERATE_NEGATIVE"
    HIGH_NEGATIVE = "HIGH_NEGATIVE"


class NewsEvent(Base):
    """News items ingested by Agent 1 with LLM sentiment analysis."""
    __tablename__ = "news_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    source = Column(String(128), nullable=False, index=True)
    headline = Column(Text, nullable=False)
    summary = Column(Text, nullable=True)
    url = Column(Text, nullable=True)
    published_at = Column(DateTime, default=datetime.utcnow, index=True)
    
    # Entity Extraction
    symbol = Column(String(32), nullable=False, index=True)  # e.g. RELIANCE.NS
    company_name = Column(String(128), nullable=False)
    sector = Column(String(64), nullable=True)

    # Sentiment Scoring (-1.0 to +1.0)
    sentiment_score = Column(Float, nullable=False)
    conviction = Column(String(32), default=SentimentConviction.NEUTRAL.value)
    confidence_pct = Column(Float, default=50.0)
    reasoning = Column(Text, nullable=True)
    trade_action = Column(String(16), default="AVOID")  # BUY, SHORT, AVOID

    # Status
    processed_for_order = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    trades = relationship("Trade", back_populates="news_event")


class Trade(Base):
    """Virtual paper-trades managed by Agent 2 & Agent 3."""
    __tablename__ = "trades"

    id = Column(Integer, primary_key=True, autoincrement=True)
    trade_ref = Column(String(64), unique=True, nullable=False, index=True)  # UUID or timestamp ref
    symbol = Column(String(32), nullable=False, index=True)
    side = Column(String(16), default=TradeSide.BUY.value)
    status = Column(String(32), default=TradeStatus.PENDING.value, index=True)

    # Position & Execution
    quantity = Column(Integer, nullable=False)
    allocated_capital = Column(Float, nullable=False)
    planned_entry = Column(Float, nullable=False)
    executed_entry = Column(Float, nullable=True)
    entry_time = Column(DateTime, nullable=True)

    # Risk Management (2:1 R:R)
    stop_loss = Column(Float, nullable=False)
    take_profit = Column(Float, nullable=False)
    trailing_stop = Column(Float, nullable=True)
    highest_price_seen = Column(Float, nullable=True)
    lowest_price_seen = Column(Float, nullable=True)

    # Agent 3 Intelligent Dynamic Decision (Sell-Off vs Hold For Next)
    decision_action = Column(String(32), default="MONITORING")  # HOLD_FOR_NEXT, SELL_OFF, MONITORING
    decision_rationale = Column(Text, nullable=True)
    decision_confidence_pct = Column(Float, default=50.0)
    decision_updated_at = Column(DateTime, nullable=True)

    # Exit Execution
    exit_price = Column(Float, nullable=True)
    exit_time = Column(DateTime, nullable=True)
    exit_reason = Column(Text, nullable=True)  # TARGET, STOP_LOSS, SELL_OFF_MOMENTUM_REVERSAL, HOLD_CARRIED

    # Performance
    realized_pnl = Column(Float, default=0.0)
    realized_pnl_pct = Column(Float, default=0.0)
    holding_duration_mins = Column(Integer, default=0)

    # Link to Sentiment
    news_event_id = Column(Integer, ForeignKey("news_events.id"), nullable=True)
    news_event = relationship("NewsEvent", back_populates="trades")

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class TickLog(Base):
    """Real-time market ticks monitored by Agent 3."""
    __tablename__ = "tick_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    trade_id = Column(Integer, ForeignKey("trades.id"), index=True)
    symbol = Column(String(32), nullable=False, index=True)
    price = Column(Float, nullable=False)
    day_high = Column(Float, nullable=True)
    day_low = Column(Float, nullable=True)
    volume = Column(Float, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    trigger_hit = Column(String(32), nullable=True)  # TARGET, STOP, NONE


class AgentEvaluation(Base):
    """Post-market performance evaluated by Agent 4."""
    __tablename__ = "agent_evaluations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    evaluation_date = Column(String(16), nullable=False, unique=True, index=True)  # YYYY-MM-DD
    total_trades = Column(Integer, default=0)
    winning_trades = Column(Integer, default=0)
    losing_trades = Column(Integer, default=0)
    win_rate_pct = Column(Float, default=0.0)
    
    total_pnl = Column(Float, default=0.0)
    total_pnl_pct = Column(Float, default=0.0)
    gross_profit = Column(Float, default=0.0)
    gross_loss = Column(Float, default=0.0)
    profit_factor = Column(Float, default=0.0)
    max_drawdown_pct = Column(Float, default=0.0)

    sentiment_accuracy_pct = Column(Float, default=0.0)
    report_markdown = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class FeedbackDataset(Base):
    """Fine-Tuning / DPO Dataset compiled by Agent 4 for continuous LLM improvement."""
    __tablename__ = "feedback_dataset"

    id = Column(Integer, primary_key=True, autoincrement=True)
    news_headline = Column(String(512), nullable=False)
    symbol = Column(String(32), nullable=False)
    predicted_sentiment = Column(Float, nullable=False)
    predicted_action = Column(String(16), nullable=False)
    llm_reasoning = Column(Text, nullable=False)

    actual_stock_return_pct = Column(Float, nullable=False)
    actual_trade_pnl = Column(Float, nullable=False)
    outcome_label = Column(String(32), nullable=False)  # WIN_ACCURATE, LOSS_FALSE_POSITIVE, etc.
    reward_score = Column(Float, nullable=False)  # -1.0 to +1.0 scalar reward
    
    created_at = Column(DateTime, default=datetime.utcnow)

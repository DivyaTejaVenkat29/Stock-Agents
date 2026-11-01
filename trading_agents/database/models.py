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
    initial_quantity = Column(Integer, nullable=True)
    allocated_capital = Column(Float, nullable=False)
    planned_entry = Column(Float, nullable=False)
    executed_entry = Column(Float, nullable=True)
    entry_time = Column(DateTime, nullable=True)

    # Staggered 50/50 Profit Booking & Break-Even Ratchet
    tp1_hit = Column(Boolean, default=False)
    partial_realized_pnl = Column(Float, default=0.0)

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


class IPOCandidate(Base):
    """Upcoming and recently listed Indian IPO analysis by Agent 5."""
    __tablename__ = "ipo_candidates"

    id = Column(Integer, primary_key=True, autoincrement=True)
    company_name = Column(String(128), nullable=False, index=True)
    symbol = Column(String(32), nullable=True, index=True)
    sector = Column(String(64), nullable=True)
    category = Column(String(32), default="MID_CAP", index=True)  # LARGE_CAP, MID_CAP, SMALL_CAP, SME
    status = Column(String(32), default="UPCOMING", index=True)  # UPCOMING, OPEN, CLOSED, LISTED

    # Issue Details
    issue_price_min = Column(Float, nullable=True)
    issue_price_max = Column(Float, nullable=True)
    lot_size = Column(Integer, nullable=True)
    issue_size_cr = Column(Float, nullable=True)
    fresh_issue_cr = Column(Float, nullable=True)
    ofs_size_cr = Column(Float, nullable=True)

    # Grey Market Premium & Subscription Demand
    gmp_amount = Column(Float, default=0.0)
    gmp_percentage = Column(Float, default=0.0)
    qib_subscription = Column(Float, default=0.0)
    nii_subscription = Column(Float, default=0.0)
    rii_subscription = Column(Float, default=0.0)
    total_subscription = Column(Float, default=0.0)

    # Valuation & Financial Benchmarks
    pe_ratio = Column(Float, nullable=True)
    industry_pe = Column(Float, nullable=True)
    revenue_growth_pct = Column(Float, nullable=True)
    profit_margin_pct = Column(Float, nullable=True)
    ronw_pct = Column(Float, nullable=True)
    pat_cr = Column(Float, nullable=True)
    
    # 3-Year Historical Track Record & Balance Sheet Solvency
    historical_financials_json = Column(Text, nullable=True)  # Stores FY22, FY23, FY24 Revenue, PAT, EBITDA in JSON
    roce_pct = Column(Float, nullable=True)                  # Return on Capital Employed (%)
    debt_to_equity = Column(Float, nullable=True)            # Debt-to-Equity Ratio
    promoter_holding_pre_pct = Column(Float, nullable=True)  # Pre-IPO Promoter Shareholding %
    promoter_holding_post_pct = Column(Float, nullable=True) # Post-IPO Promoter Shareholding %

    # Agent 5 AI Decision Outputs
    apply_recommendation = Column(String(64), default="AVOID")
    # Options: APPLY_HIGH_CONVICTION, APPLY_FOR_LISTING_GAINS, APPLY_LONG_TERM, AVOID
    post_ipo_buy_recommendation = Column(String(64), default="AVOID_LONG_TERM")
    # Options: STRONG_BUY_POST_LISTING, BUY_ON_DIPS, ACCUMULATE, AVOID_LONG_TERM
    expected_listing_gain_pct = Column(Float, default=0.0)
    conviction_score = Column(Float, default=0.5)

    # Detailed AI Rationale & Business Details
    business_summary = Column(Text, nullable=True)        # What the company does, business model & manufacturing
    key_products_services = Column(Text, nullable=True)   # Specific products made & service offerings (JSON / text)
    target_markets_clients = Column(Text, nullable=True)  # Client base, end markets & export/domestic footprint
    strengths_json = Column(Text, nullable=True)  # Pros array in JSON
    risks_json = Column(Text, nullable=True)      # Cons array in JSON
    llm_summary = Column(Text, nullable=True)      # Deep AI quantitative breakdown

    # Timings
    open_date = Column(String(32), nullable=True)
    close_date = Column(String(32), nullable=True)
    listing_date = Column(String(32), nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


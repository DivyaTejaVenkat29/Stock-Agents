"""Configuration and Environment Settings for Multi-Agent Paper-Trading System."""

import os
from pathlib import Path
from pydantic import BaseModel, Field

# Load .env if present
try:
    env_file = Path(__file__).resolve().parent / ".env"
    if env_file.exists():
        with open(env_file, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    os.environ.setdefault(k.strip(), v.strip().strip("\"'"))
except Exception:
    pass

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "paper_trading.db"
FEEDBACK_DATASET_PATH = BASE_DIR / "feedback_dataset.jsonl"
REPORTS_DIR = BASE_DIR / "reports"
REPORTS_DIR.mkdir(parents=True, exist_ok=True)


class TradingConfig(BaseModel):
    # Database Settings (MySQL vs SQLite)
    db_type: str = Field(default_factory=lambda: os.getenv("DB_TYPE", "mysql").lower(), description="Database dialect: 'mysql' or 'sqlite'")
    mysql_host: str = Field(default_factory=lambda: os.getenv("MYSQL_HOST", "localhost"))
    mysql_port: int = Field(default_factory=lambda: int(os.getenv("MYSQL_PORT", "3306")))
    mysql_user: str = Field(default_factory=lambda: os.getenv("MYSQL_USER", "root"))
    mysql_password: str = Field(default_factory=lambda: os.getenv("MYSQL_PASSWORD", "Teja123$"))
    mysql_database: str = Field(default_factory=lambda: os.getenv("MYSQL_DATABASE", "stock_trading_db"))

    # Virtual Capital & Risk Management
    initial_capital: float = Field(default=10_00_000.0, description="Virtual starting capital in INR (₹10 Lakhs)")
    max_capital_per_trade_pct: float = Field(default=5.0, description="Max 5% capital per single trade")
    max_open_positions: int = Field(default=8, description="Max concurrent intraday positions")
    
    # Target and Stop-Loss Rules (2:1 Risk-to-Reward Ratio)
    stop_loss_pct: float = Field(default=1.5, description="Stop loss percentage (1.5%)")
    take_profit_pct: float = Field(default=3.0, description="Target profit percentage (3.0% = 2:1 R:R)")
    trailing_stop_enabled: bool = Field(default=True, description="Enable trailing stop loss on +1.5% unrealized gain")
    trailing_stop_trigger_pct: float = Field(default=1.5, description="Trigger trailing stop when stock hits +1.5%")
    trailing_stop_distance_pct: float = Field(default=1.0, description="Trail behind peak price by 1.0%")

    # Intraday Timing (IST)
    market_open_time: str = Field(default="09:15", description="Market open time IST")
    market_close_time: str = Field(default="15:30", description="Market close time IST")
    auto_square_off_time: str = Field(default="15:15", description="Forced intraday square off time IST")
    pre_market_trigger_time: str = Field(default="08:30", description="Agent 1 news trigger IST")
    virtual_order_trigger_time: str = Field(default="09:00", description="Agent 2 order setup trigger IST")
    post_market_trigger_time: str = Field(default="16:00", description="Agent 4 evaluation trigger IST")

    # Sentiment Thresholds
    high_conviction_buy_threshold: float = Field(default=0.45, description="Score >= +0.45 generates BUY order")
    high_conviction_short_threshold: float = Field(default=-0.45, description="Score <= -0.45 generates SHORT/AVOID")
    min_confidence_pct: float = Field(default=60.0, description="Minimum conviction confidence percentage")

    # LLM Settings (Groq / Ollama / Gemini / OpenAI / Built-in Quant Rule Engine)
    groq_api_key: str = Field(default_factory=lambda: os.getenv("GROQ_API_KEY", ""))
    groq_model: str = Field(default_factory=lambda: os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"))
    ollama_base_url: str = Field(default_factory=lambda: os.getenv("OLLAMA_BASE_URL", "http://localhost:11434"))
    ollama_model: str = Field(default_factory=lambda: os.getenv("OLLAMA_MODEL", ""))
    gemini_api_key: str = Field(default_factory=lambda: os.getenv("GEMINI_API_KEY", ""))
    openai_api_key: str = Field(default_factory=lambda: os.getenv("OPENAI_API_KEY", ""))
    llm_model: str = Field(default_factory=lambda: os.getenv("LLM_MODEL", "gpt-4o-mini"))

    @property
    def database_url(self) -> str:
        """Construct database URL based on configured DB_TYPE."""
        if self.db_type == "mysql":
            pwd_part = f":{self.mysql_password}" if self.mysql_password else ""
            return f"mysql+pymysql://{self.mysql_user}{pwd_part}@{self.mysql_host}:{self.mysql_port}/{self.mysql_database}?charset=utf8mb4"
        return f"sqlite:///{DATABASE_PATH}"


CONFIG = TradingConfig()
DATABASE_URL = CONFIG.database_url

# Real-Time Pre-market & Live Market Financial News Feeds
REAL_TIME_NEWS_FEEDS = [
    {
        "id": "google_news_nse",
        "name": "Google News NSE Stocks & Earnings",
        "url": "https://news.google.com/rss/search?q=NSE+stocks+India+order+profit+shares+target&hl=en-IN&gl=IN&ceid=IN:en",
        "type": "rss",
    },
    {
        "id": "livemint_markets",
        "name": "LiveMint Stock Markets",
        "url": "https://www.livemint.com/rss/markets",
        "type": "rss",
    },
    {
        "id": "moneycontrol_business",
        "name": "MoneyControl Business & Stocks",
        "url": "https://www.moneycontrol.com/rss/business.xml",
        "type": "rss",
    },
    {
        "id": "moneycontrol_top",
        "name": "MoneyControl Top News",
        "url": "https://www.moneycontrol.com/rss/MCtopnews.xml",
        "type": "rss",
    },
    {
        "id": "economic_times_stocks",
        "name": "Economic Times Stocks & Markets",
        "url": "https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms",
        "type": "rss",
    },
    {
        "id": "business_standard_markets",
        "name": "Business Standard Markets",
        "url": "https://www.business-standard.com/rss/markets-106.rss",
        "type": "rss",
    },
]

# Major Active Nifty Tickers for direct real-time news polling
ACTIVE_INDIAN_TICKERS = [
    "RELIANCE.NS", "HDFCBANK.NS", "TCS.NS", "INFY.NS", "ICICIBANK.NS",
    "TMPV.NS", "TMCV.NS", "SBIN.NS", "BHARTIARTL.NS", "ITC.NS", "LT.NS",
    "BAJFINANCE.NS", "SUNPHARMA.NS", "TITAN.NS", "MARUTI.NS", "NTPC.NS",
    "POWERGRID.NS", "COALINDIA.NS", "TATASTEEL.NS", "HINDUNILVR.NS", "JSWSTEEL.NS",
    "CIPLA.NS", "DRREDDY.NS", "TRENT.NS", "ETERNAL.NS", "JIOFIN.NS", "IREDA.NS"
]

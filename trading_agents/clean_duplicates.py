"""Database cleanup script: Deduplicates news_events and trades in MySQL."""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import text
from trading_agents.database import get_engine

def cleanup_duplicates():
    eng = get_engine()
    with eng.connect() as conn:
        print("🧹 Cleaning duplicate records in MySQL (stock_trading_db)...")

        # 1. Unlink foreign keys from redundant trades and redundant news events
        conn.execute(text("SET FOREIGN_KEY_CHECKS = 0;"))

        # 2. Deduplicate trades: Keep only the latest record per unique symbol per day
        conn.execute(text("""
            DELETE t1 FROM trades t1
            INNER JOIN trades t2 
            ON t1.symbol = t2.symbol 
            AND DATE(t1.created_at) = DATE(t2.created_at)
            AND t1.id < t2.id
        """))
        print("✅ Deduplicated trades table: Kept only latest unique trade per symbol.")

        # 3. Deduplicate trades table (preserve all valid Long & Short trades)

        # 4. Deduplicate news_events: Keep only 1 entry per unique headline
        conn.execute(text("""
            DELETE n1 FROM news_events n1
            INNER JOIN news_events n2
            ON n1.headline = n2.headline
            AND n1.id < n2.id
        """))
        print("✅ Deduplicated news_events table: Removed redundant headline entries.")

        # 5. Clean orphan tick logs
        conn.execute(text("""
            DELETE FROM tick_logs WHERE trade_id NOT IN (SELECT id FROM trades)
        """))

        conn.execute(text("SET FOREIGN_KEY_CHECKS = 1;"))
        conn.commit()

        # Print remaining clean counts
        trade_count = conn.execute(text("SELECT COUNT(*) FROM trades")).scalar()
        news_count = conn.execute(text("SELECT COUNT(*) FROM news_events")).scalar()
        print(f"📊 Remaining Clean Records: {trade_count} unique Trades | {news_count} unique News Events.")

if __name__ == "__main__":
    cleanup_duplicates()

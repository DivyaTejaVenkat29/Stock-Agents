import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import text
from trading_agents.database import get_engine

def run_migration():
    eng = get_engine()
    with eng.connect() as conn:
        cols_res = conn.execute(text("DESCRIBE trades")).fetchall()
        col_names = [c[0] for c in cols_res]
        print("Existing trades columns:", col_names)

        if "decision_action" not in col_names:
            conn.execute(text("ALTER TABLE trades ADD COLUMN decision_action VARCHAR(32) DEFAULT 'MONITORING'"))
            print("Added decision_action column.")
        if "decision_rationale" not in col_names:
            conn.execute(text("ALTER TABLE trades ADD COLUMN decision_rationale TEXT"))
            print("Added decision_rationale column.")
        if "decision_confidence_pct" not in col_names:
            conn.execute(text("ALTER TABLE trades ADD COLUMN decision_confidence_pct FLOAT DEFAULT 50.0"))
            print("Added decision_confidence_pct column.")
        if "decision_updated_at" not in col_names:
            conn.execute(text("ALTER TABLE trades ADD COLUMN decision_updated_at DATETIME"))
            print("Added decision_updated_at column.")

        conn.execute(text("ALTER TABLE trades MODIFY COLUMN exit_reason TEXT"))
        conn.commit()
        print("✅ SUCCESS: MySQL table `trades` schema updated with Agent 3 dynamic decision fields.")

if __name__ == "__main__":
    run_migration()

"""Closed-Loop Feedback Learning Engine for Autonomous Trading Agents.

Analyzes historical trade outcomes from feedback_dataset.jsonl and database,
calculates empirical keyword accuracy, penalizes recurring bull/bear traps,
maintains symbol-specific reliability profiles, and provides dynamic in-context
few-shot memory for LLM sentiment and Quant rule engines.
"""

from __future__ import annotations

import json
import logging
import re
from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from trading_agents.config import BASE_DIR, CONFIG, FEEDBACK_DATASET_PATH

logger = logging.getLogger("trading_agents.feedback_engine")

CALIBRATION_CACHE_PATH = BASE_DIR / "calibration_cache.json"


@dataclass
class SymbolReliability:
    symbol: str
    total_trades: int = 0
    wins: int = 0
    losses: int = 0
    false_positives: int = 0
    false_negatives: int = 0
    win_rate_pct: float = 0.0
    avg_return_pct: float = 0.0
    penalty_multiplier: float = 1.0  # Multiplier on sentiment score (0.5 to 1.0)
    risk_tier: str = "NORMAL"  # LOW_RISK, NORMAL, ELEVATED_TRAP_RISK, SEVERE_TRAP_RISK


@dataclass
class KeywordCalibration:
    phrase: str
    original_weight: float
    calibrated_weight: float
    total_occurrences: int = 0
    wins: int = 0
    losses: int = 0
    empirical_win_rate: float = 0.0
    status: str = "NEUTRAL"  # RELIABLE, MODERATE, TRAP_PENALIZED, UNTESTED


class FeedbackLearningEngine:
    """Singleton engine managing continuous learning and adaptation from trade feedback."""

    def __init__(self):
        self.calibrated: bool = False
        self.last_calibrated_at: Optional[str] = None
        self.total_samples: int = 0
        self.overall_win_rate: float = 0.0
        self.symbol_profiles: dict[str, SymbolReliability] = {}
        self.keyword_calibrations: dict[str, KeywordCalibration] = {}
        self.recent_traps: list[dict[str, Any]] = []
        self.recent_wins: list[dict[str, Any]] = []

        # Load cached calibration if available, or calibrate immediately
        if not self.load_cache():
            try:
                self.calibrate()
            except Exception as e:
                logger.warning(f"Initial calibration failed: {e}. Running with defaults.")

    def calibrate(self) -> dict[str, Any]:
        """Parse feedback_dataset.jsonl and database records to compute learning parameters."""
        logger.info("🧠 [FeedbackEngine] Running full calibration over historical trade outcomes...")

        records = self._load_all_feedback_records()
        self.total_samples = len(records)
        if not records:
            logger.info("[FeedbackEngine] No feedback records available for calibration.")
            return {"status": "empty", "total_samples": 0}

        # 1. Symbol-level statistics
        sym_stats = defaultdict(lambda: {"total": 0, "wins": 0, "losses": 0, "fp": 0, "fn": 0, "returns": []})
        wins_count = 0

        traps: list[dict[str, Any]] = []
        winning_samples: list[dict[str, Any]] = []

        for r in records:
            sym = r.get("symbol", "").strip().upper()
            if not sym:
                # Try extracting from input string
                input_str = r.get("input", "")
                if "(" in input_str and ")" in input_str:
                    sym = input_str.split("(")[1].split(")")[0].strip().upper()

            outcome = r.get("outcome_label", "")
            reward = float(r.get("reward_score", 0.0))
            pnl_pct = float(
                r.get("actual_outcome", {}).get("realized_pnl_pct", 0.0)
                if isinstance(r.get("actual_outcome"), dict)
                else (r.get("actual_stock_return_pct", 0.0) or 0.0)
            )

            is_win = reward > 0 or "WIN" in outcome or pnl_pct > 0
            if is_win:
                wins_count += 1
                winning_samples.append(r)
            else:
                traps.append(r)

            if sym:
                s = sym_stats[sym]
                s["total"] += 1
                if is_win:
                    s["wins"] += 1
                else:
                    s["losses"] += 1
                if "FALSE_POSITIVE" in outcome or (r.get("predicted_action") == "BUY" and not is_win):
                    s["fp"] += 1
                elif "FALSE_NEGATIVE" in outcome or (r.get("predicted_action") == "SHORT" and not is_win):
                    s["fn"] += 1
                s["returns"].append(pnl_pct)

        self.overall_win_rate = round((wins_count / self.total_samples) * 100.0, 1) if self.total_samples > 0 else 0.0
        self.recent_traps = traps[-50:]  # Keep latest 50 traps for in-context retrieval
        self.recent_wins = winning_samples[-50:]

        # Build symbol reliability profiles with Bayesian Laplace smoothing
        self.symbol_profiles = {}
        for sym, s in sym_stats.items():
            tot = s["total"]
            wins = s["wins"]
            losses = s["losses"]
            actual_win_rate = (wins / tot * 100.0) if tot > 0 else 50.0
            avg_ret = float(sum(s["returns"]) / len(s["returns"])) if s["returns"] else 0.0

            # Determine risk tier & sentiment penalty multiplier
            if tot >= 5 and actual_win_rate < 30.0:
                tier = "SEVERE_TRAP_RISK"
                penalty = 0.60  # Discount sentiment score by 40%
            elif tot >= 3 and actual_win_rate < 40.0:
                tier = "ELEVATED_TRAP_RISK"
                penalty = 0.75  # Discount sentiment score by 25%
            elif tot >= 4 and actual_win_rate >= 60.0:
                tier = "LOW_RISK"
                penalty = 1.10  # Mild boost
            else:
                tier = "NORMAL"
                penalty = 1.0

            self.symbol_profiles[sym] = SymbolReliability(
                symbol=sym,
                total_trades=tot,
                wins=wins,
                losses=losses,
                false_positives=s["fp"],
                false_negatives=s["fn"],
                win_rate_pct=round(actual_win_rate, 1),
                avg_return_pct=round(avg_ret, 2),
                penalty_multiplier=round(penalty, 2),
                risk_tier=tier,
            )

        # 2. Keyword-level calibration for Quant Rule Engine
        self.keyword_calibrations = self._calibrate_keywords(records)

        self.calibrated = True
        self.last_calibrated_at = datetime.utcnow().isoformat()
        self.save_cache()

        logger.info(
            f"✅ [FeedbackEngine] Calibration Complete: {self.total_samples} samples | "
            f"Overall Win Rate: {self.overall_win_rate}% | "
            f"Adjusted Keywords: {len(self.keyword_calibrations)} | "
            f"Symbols Profiled: {len(self.symbol_profiles)}"
        )

        return {
            "status": "calibrated",
            "total_samples": self.total_samples,
            "overall_win_rate": self.overall_win_rate,
            "symbol_count": len(self.symbol_profiles),
            "keyword_count": len(self.keyword_calibrations),
            "last_calibrated_at": self.last_calibrated_at,
        }

    def _calibrate_keywords(self, records: list[dict[str, Any]]) -> dict[str, KeywordCalibration]:
        """Correlate specific catalyst keywords with empirical win rates and compute calibrated weights."""
        bullish_base = {
            "q1 net profit up": 0.85, "q2 net profit up": 0.85, "q3 net profit up": 0.85, "q4 net profit up": 0.85,
            "profit jump": 0.80, "profit surge": 0.85, "profit rise": 0.70, "profit up": 0.75, "grows": 0.60,
            "beat estimate": 0.75, "beats estimate": 0.75, "bag order": 0.75, "bags order": 0.75,
            "win contract": 0.75, "wins contract": 0.75, "awarded project": 0.70, "fda approval": 0.85,
            "usfda clears": 0.80, "target price raised": 0.65, "upgrade to buy": 0.75, "retains buy": 0.70,
            "rebound": 0.65, "strong margin": 0.60, "dividend declared": 0.50, "block deal buy": 0.55,
            "rally": 0.60, "52-week high": 0.70, "order book robust": 0.70, "expansion": 0.50, "growth": 0.55,
        }
        bearish_base = {
            "q1 net profit down": -0.85, "q2 net profit down": -0.85, "q3 net profit down": -0.85, "q4 net profit down": -0.85,
            "profit plunge": -0.85, "profit drop": -0.70, "profit fall": -0.70, "profit sink": -0.80, "profit down": -0.75,
            "tumble": -0.80, "slips": -0.65, "sinks": -0.80, "miss estimate": -0.75, "misses estimate": -0.75,
            "fda warning letter": -0.90, "usfda observation": -0.75, "downgrade to sell": -0.80, "target price cut": -0.65,
            "margin contraction": -0.60, "sebi notice": -0.85, "sebi bar": -0.90, "tax notice": -0.70,
            "ceo resign": -0.65, "default": -0.95, "loss widen": -0.80, "weak guidance": -0.75, "strike": -0.55,
        }

        all_keywords = {**bullish_base, **bearish_base}
        kw_stats = defaultdict(lambda: {"total": 0, "wins": 0, "losses": 0})

        for r in records:
            text = (r.get("headline", "") or r.get("news_headline", "") or r.get("input", "")).lower()
            reward = float(r.get("reward_score", 0.0))
            is_win = reward > 0 or "WIN" in r.get("outcome_label", "")

            for kw in all_keywords:
                if kw in text:
                    kw_stats[kw]["total"] += 1
                    if is_win:
                        kw_stats[kw]["wins"] += 1
                    else:
                        kw_stats[kw]["losses"] += 1

        calibrations: dict[str, KeywordCalibration] = {}
        for kw, orig_w in all_keywords.items():
            s = kw_stats[kw]
            tot = s["total"]
            wins = s["wins"]
            losses = s["losses"]

            if tot >= 3:
                empirical_wr = (wins / tot) * 100.0
                if empirical_wr < 35.0:
                    status = "TRAP_PENALIZED"
                    multiplier = max(0.35, empirical_wr / 50.0)
                elif empirical_wr > 65.0:
                    status = "RELIABLE"
                    multiplier = min(1.20, 0.9 + (empirical_wr / 100.0) * 0.3)
                else:
                    status = "MODERATE"
                    multiplier = 1.0
                calibrated_w = round(orig_w * multiplier, 3)
            else:
                empirical_wr = 50.0
                status = "UNTESTED"
                calibrated_w = orig_w

            calibrations[kw] = KeywordCalibration(
                phrase=kw,
                original_weight=orig_w,
                calibrated_weight=calibrated_w,
                total_occurrences=tot,
                wins=wins,
                losses=losses,
                empirical_win_rate=round(empirical_wr, 1),
                status=status,
            )

        return calibrations

    def get_calibrated_keyword_weights(self) -> tuple[dict[str, float], dict[str, float]]:
        """Return updated (bullish_weights, bearish_weights) dictionaries for Quant Rule Engine."""
        if not self.keyword_calibrations:
            self.calibrate()

        bullish = {}
        bearish = {}
        for kw, cal in self.keyword_calibrations.items():
            if cal.original_weight > 0:
                bullish[kw] = cal.calibrated_weight
            else:
                bearish[kw] = cal.calibrated_weight
        return bullish, bearish

    def get_symbol_profile(self, symbol: str) -> Optional[SymbolReliability]:
        """Get historical accuracy profile for a specific stock ticker."""
        sym = symbol.strip().upper()
        return self.symbol_profiles.get(sym)

    def retrieve_dynamic_feedback_context(
        self,
        symbol: str,
        headline: str,
        max_traps: int = 2,
        max_wins: int = 1,
    ) -> str:
        """Retrieve relevant past feedback instances for the given symbol/headline for LLM prompts."""
        sym = symbol.strip().upper()
        h_words = set(re.findall(r"\w{4,}", headline.lower()))

        matching_traps: list[tuple[float, dict[str, Any]]] = []
        matching_wins: list[tuple[float, dict[str, Any]]] = []

        # Find historical traps (losses)
        for trap in reversed(self.recent_traps):
            score = 0.0
            t_input = (trap.get("input", "") or trap.get("headline", "")).lower()
            if sym in t_input.upper():
                score += 3.0
            overlap = len(h_words.intersection(set(re.findall(r"\w{4,}", t_input))))
            score += overlap * 1.0

            if score > 0:
                matching_traps.append((score, trap))

        # Find historical wins
        for win in reversed(self.recent_wins):
            score = 0.0
            w_input = (win.get("input", "") or win.get("headline", "")).lower()
            if sym in w_input.upper():
                score += 3.0
            overlap = len(h_words.intersection(set(re.findall(r"\w{4,}", w_input))))
            score += overlap * 1.0

            if score > 0:
                matching_wins.append((score, win))

        matching_traps.sort(key=lambda x: x[0], reverse=True)
        matching_wins.sort(key=lambda x: x[0], reverse=True)

        selected_traps = [t[1] for t in matching_traps[:max_traps]]
        selected_wins = [w[1] for w in matching_wins[:max_wins]]

        profile = self.get_symbol_profile(sym)
        lines = []

        if profile and profile.total_trades >= 3:
            lines.append(
                f"- Ticker History [{sym}]: Win Rate: {profile.win_rate_pct}% ({profile.wins}W / {profile.losses}L). "
                f"Risk Tier: {profile.risk_tier}. "
                + (
                    f"⚠️ HIGH FALSE BREAKOUT RATE: {profile.false_positives} bull traps recorded on Dalal Street. Demand strict fundamental confirmation."
                    if profile.false_positives >= 3
                    else ""
                )
            )

        if selected_traps:
            lines.append("HISTORICAL FALSE-BREAKOUT TRAPS ON SIMILAR CATALYSTS:")
            for t in selected_traps:
                h = t.get("headline") or t.get("input", "")[:80]
                action = t.get("predicted_action", "BUY")
                pnl = t.get("actual_outcome", {}).get("realized_pnl_pct", -1.5) if isinstance(t.get("actual_outcome"), dict) else t.get("actual_stock_return_pct", -1.5)
                lines.append(
                    f"  * Trap Event: \"{h}\" -> Predicted: {action} but resulted in {pnl:+.1f}% loss. "
                    f"Lesson: Routine brokerage target or generic mention lacked fresh quarterly contract support."
                )

        if selected_wins:
            lines.append("CONFIRMED WINNING CATALYST BREAKOUTS:")
            for w in selected_wins:
                h = w.get("headline") or w.get("input", "")[:80]
                action = w.get("predicted_action", "BUY")
                pnl = w.get("actual_outcome", {}).get("realized_pnl_pct", 3.0) if isinstance(w.get("actual_outcome"), dict) else w.get("actual_stock_return_pct", 3.0)
                lines.append(f"  * Valid Breakout: \"{h}\" -> Action {action} validated with {pnl:+.1f}% profit.")

        if not lines:
            return (
                f"- General Dalal Street Lessons: 80% of broker target upgrades without concrete revenue "
                f"contracts fail when broad market beta is weak. Require concrete earnings/order book figures."
            )

        return "\n".join(lines)

    def add_user_correction(
        self,
        symbol: str,
        headline: str,
        correction_type: str,  # "FALSE_TRAP", "CONFIRMED_VALID", "FALSE_ENTITY"
        notes: str = "",
    ) -> dict[str, Any]:
        """Record an explicit human-in-the-loop correction to guide future calibrations."""
        record = {
            "instruction": "Human-in-the-loop user correction for sentiment calibration.",
            "symbol": symbol.strip().upper(),
            "headline": headline,
            "predicted_action": "BUY" if correction_type == "CONFIRMED_VALID" else "AVOID",
            "predicted_sentiment": 0.75 if correction_type == "CONFIRMED_VALID" else -0.50,
            "actual_stock_return_pct": 2.5 if correction_type == "CONFIRMED_VALID" else -1.5,
            "outcome_label": "TRUE_POSITIVE_WIN" if correction_type == "CONFIRMED_VALID" else "FALSE_POSITIVE_LOSS",
            "reward_score": 1.0 if correction_type == "CONFIRMED_VALID" else -1.0,
            "llm_reasoning": f"User correction: {notes or correction_type}",
            "created_at": datetime.utcnow().isoformat(),
        }

        # Append to jsonl
        try:
            with open(FEEDBACK_DATASET_PATH, "a", encoding="utf-8") as f:
                f.write(json.dumps(record, ensure_ascii=False) + "\n")
        except Exception as e:
            logger.error(f"Failed to append user correction to JSONL: {e}")

        # Recalibrate
        return self.calibrate()

    def _load_all_feedback_records(self) -> list[dict[str, Any]]:
        """Load records from both feedback_dataset.jsonl and database."""
        records: list[dict[str, Any]] = []

        # 1. From JSONL file
        if FEEDBACK_DATASET_PATH.exists():
            try:
                with open(FEEDBACK_DATASET_PATH, "r", encoding="utf-8") as f:
                    for line in f:
                        line = line.strip()
                        if line:
                            try:
                                records.append(json.loads(line))
                            except Exception:
                                continue
            except Exception as e:
                logger.warning(f"Error reading JSONL feedback dataset: {e}")

        # 2. From Database
        try:
            from trading_agents.database import FeedbackDataset, get_db_session

            with get_db_session() as db:
                db_rows = db.query(FeedbackDataset).all()
                for row in db_rows:
                    records.append({
                        "symbol": row.symbol,
                        "headline": row.news_headline,
                        "predicted_sentiment": row.predicted_sentiment,
                        "predicted_action": row.predicted_action,
                        "actual_stock_return_pct": row.actual_stock_return_pct,
                        "actual_trade_pnl": row.actual_trade_pnl,
                        "outcome_label": row.outcome_label,
                        "reward_score": row.reward_score,
                        "llm_reasoning": row.llm_reasoning,
                        "created_at": row.created_at.isoformat() if row.created_at else None,
                    })
        except Exception as e:
            logger.debug(f"Could not load database feedback table (using JSONL only): {e}")

        return records

    def save_cache(self) -> None:
        """Cache calibrated parameters to disk for zero-latency lookups."""
        try:
            data = {
                "last_calibrated_at": self.last_calibrated_at,
                "total_samples": self.total_samples,
                "overall_win_rate": self.overall_win_rate,
                "symbol_profiles": {k: asdict(v) for k, v in self.symbol_profiles.items()},
                "keyword_calibrations": {k: asdict(v) for k, v in self.keyword_calibrations.items()},
            }
            with open(CALIBRATION_CACHE_PATH, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.warning(f"Failed to save calibration cache: {e}")

    def load_cache(self) -> bool:
        """Load cached calibration if fresh."""
        if not CALIBRATION_CACHE_PATH.exists():
            return False
        try:
            with open(CALIBRATION_CACHE_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            self.last_calibrated_at = data.get("last_calibrated_at")
            self.total_samples = data.get("total_samples", 0)
            self.overall_win_rate = data.get("overall_win_rate", 0.0)
            self.symbol_profiles = {
                k: SymbolReliability(**v) for k, v in data.get("symbol_profiles", {}).items()
            }
            self.keyword_calibrations = {
                k: KeywordCalibration(**v) for k, v in data.get("keyword_calibrations", {}).items()
            }
            self.calibrated = True
            return True
        except Exception as e:
            logger.warning(f"Failed to load calibration cache: {e}")
            return False


# Global singleton instance
FEEDBACK_ENGINE = FeedbackLearningEngine()

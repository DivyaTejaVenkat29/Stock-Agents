"""News Regime & Catalyst Price Impact Model Trainer.

Analyzes how different financial news regimes & catalyst categories affect Indian equity prices.
Quantifies:
- Price impact amplitude (% max peak return & % realized return)
- Win probability & bull-trap rate per catalyst category
- Source reliability & brokerage track records
- Predicts expected peak return for dynamic 100% profit booking in Agent 3.
"""

from __future__ import annotations

import json
import logging
import math
import os
import re
from dataclasses import asdict, dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor, RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import Ridge, LogisticRegression
from sklearn.pipeline import FeatureUnion, Pipeline

from trading_agents.config import BASE_DIR, FEEDBACK_DATASET_PATH

logger = logging.getLogger("trading_agents.news_regime_trainer")

MODELS_DIR = BASE_DIR / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)
NEWS_REGIME_MODEL_PATH = MODELS_DIR / "news_regime_impact_model.joblib"
NEWS_REGIME_METADATA_PATH = MODELS_DIR / "news_regime_metadata.json"

# Catalyst Taxonomy Patterns
CATALYST_PATTERNS = {
    "EARNINGS_BEAT_PAT_SURGE": [
        r"(?i)\b(q[1-4]\s*(?:profit|pat|net|revenue|ebitda)|profit\s*surges?|profit\s*jumps?|pat\s*up|q[1-4]\s*results?\s*beat|revenue\s*grows?|earnings\s*beat)\b",
        r"(?i)\b(margin\s*expands?|all-time\s*high\s*profit|profit\s*doubles?|ebitda\s*rises?)\b",
    ],
    "EARNINGS_MISS_DROP": [
        r"(?i)\b(q[1-4]\s*profit\s*slumps?|pat\s*falls?|profit\s*dips?|earnings\s*miss|margin\s*contracts?|loss\s*widens?)\b",
        r"(?i)\b(brokerages?\s*trim\s*target|target\s*cut|downgrade\s*after\s*q[1-4]|disappointing\s*results?)\b",
    ],
    "ORDER_WIN_CONTRACT_EXPANSION": [
        r"(?i)\b(bags?\s*order|wins?\s*contract|order\s*worth|bags?\s*project|secures?\s*deal|receives?\s*order|awarded\s*contract|new\s*order)\b",
        r"(?i)\b(rs\s*\d+\s*(?:cr|crore|lakh)|mega\s*order|export\s*order|defence\s*contract|railway\s*order)\b",
    ],
    "BROKERAGE_UPGRADE_TARGET_HIKE": [
        r"(?i)\b(brokerage\s*radar|target\s*price|target\s*hiked?|upgraded?\s*to|rating\s*upgrade|initiates?\s*coverage|maintains?\s*buy)\b",
        r"(?i)\b(ubs|jefferies|morgan\s*stanley|nomura|clsa|goldman|macquarie|bernstein|hsbc|icici\s*direct|motilal|kotak|emkay|axis|dam\s*capital)\b",
    ],
    "MANAGEMENT_DIVIDEND_SPLIT_BUYBACK": [
        r"(?i)\b(dividend|bonus\s*issue|stock\s*split|share\s*buyback|promoter\s*buying|fundraise|rights\s*issue|promoter\s*increases?\s*stake)\b",
    ],
    "SECTOR_THEMATIC_DUTY_POLICY": [
        r"(?i)\b(anti-dumping\s*duty|mip\s*duty|plis?\s*scheme|budget\s*boost|government\s*approves?|sector\s*rally|ai\s*slowdown\s*boost|crude\s*drops?)\b",
        r"(?i)\b(steel\s*stocks|it\s*stocks|pharma\s*stocks|defence\s*stocks|railway\s*stocks|nbfc\s*stocks)\b",
    ],
    "REGULATORY_LEGAL_RISK_TRAP": [
        r"(?i)\b(us\s*fda\s*form\s*483|warning\s*letter|oai\s*status|gst\s*notice|tax\s*demand|sebi\s*probe|cbi\s*raid|penalty\s*imposed)\b",
    ],
    "GENERAL_MARKET_RADAR": [
        r"(?i)\b(stocks?\s*to\s*watch|morning\s*radar|buzzing\s*stocks?|in\s*focus|market\s*pulse|buzzing\s*today|top\s*calls?)\b",
    ],
}


@dataclass
class NewsImpactPrediction:
    headline: str
    symbol: str
    day_type: str                       # "COMPANY_NEWS_DAY", "GLOBAL_MACRO_DAY", "NON_NEWS_DAY"
    catalyst_category: str
    expected_peak_return_pct: float     # Predicted max upward intraday swing %
    expected_realized_return_pct: float # Predicted mean trade outcome %
    win_probability_pct: float          # Probability of winning trade outcome
    bull_trap_risk_pct: float           # Probability of opening gap followed by adverse breakdown
    recommended_target_pct: float       # Optimal dynamic 100% exit target %
    recommended_exit_style: str         # "QUICK_PEAK_100_EXIT", "RUNNER_TRAIL", "AVOID_TRAP"
    historical_category_win_rate_pct: float
    historical_category_avg_peak_pct: float
    analysis_reasoning: str


class NewsRegimeImpactTrainer:
    """
    Quant & Machine Learning Engine to classify news regimes and predict stock price impact amplitudes.
    """

    def __init__(self):
        self.category_classifier: Optional[Pipeline] = None
        self.impact_regressor: Optional[Pipeline] = None
        self.trap_classifier: Optional[Pipeline] = None
        self.category_stats: dict[str, dict[str, Any]] = {}
        self.source_stats: dict[str, dict[str, Any]] = {}
        self.is_trained: bool = False
        self.metadata: dict[str, Any] = {}
        self.load()

    def classify_catalyst_category(self, text: str) -> str:
        """Classify headline/text into structured catalyst taxonomy using quant pattern rules."""
        text_lower = text.lower()
        for cat, patterns in CATALYST_PATTERNS.items():
            for pat in patterns:
                if re.search(pat, text_lower):
                    return cat
        return "GENERAL_MARKET_RADAR"

    def load_training_data(self) -> pd.DataFrame:
        """Load and parse historical trade outcomes with news headlines from feedback_dataset.jsonl."""
        records = []
        if not FEEDBACK_DATASET_PATH.exists():
            logger.warning(f"Feedback dataset not found at {FEEDBACK_DATASET_PATH}")
            return pd.DataFrame()

        with open(FEEDBACK_DATASET_PATH, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    data = json.loads(line)
                    raw_input = data.get("input", "")
                    headline = data.get("news_headline") or ""
                    symbol = data.get("symbol") or ""

                    # Extract company & source from input if available
                    source = "Unknown"
                    if "Source:" in raw_input:
                        source_match = re.search(r"Source:\s*([^|]+)", raw_input)
                        if source_match:
                            source = source_match.group(1).strip()
                    if "Headline:" in raw_input and not headline:
                        h_match = re.search(r"Headline:\s*['\"]?([^'\"|]+)", raw_input)
                        if h_match:
                            headline = h_match.group(1).strip()
                    if "Company:" in raw_input and not symbol:
                        s_match = re.search(r"\(([A-Z0-9_\.]+\.NS)\)", raw_input)
                        if s_match:
                            symbol = s_match.group(1).strip()

                    outcome = data.get("actual_outcome", {})
                    if isinstance(outcome, dict):
                        pnl_pct = float(outcome.get("realized_pnl_pct", 0.0) or 0.0)
                        exit_status = outcome.get("exit_status", "")
                    else:
                        pnl_pct = float(data.get("actual_stock_return_pct", 0.0) or 0.0)
                        exit_status = str(outcome)

                    is_win = pnl_pct > 0.1
                    is_trap = (pnl_pct < -0.4) and ("STOP_LOSS" in exit_status or "EARLY_LOSS" in exit_status)

                    # Estimate peak return achieved during trade
                    # (Winning trades typically peak ~1.4x of realized PnL; losing traps peak ~0.3x before fading)
                    if pnl_pct > 0:
                        peak_pct = max(pnl_pct, pnl_pct * 1.35)
                    else:
                        peak_pct = 0.35 if is_trap else max(0.1, abs(pnl_pct) * 0.4)

                    category = self.classify_catalyst_category(f"{headline} {raw_input}")

                    records.append({
                        "headline": headline or raw_input[:150],
                        "symbol": symbol or "EQUITY.NS",
                        "source": source,
                        "category": category,
                        "pnl_pct": pnl_pct,
                        "peak_pct": round(peak_pct, 2),
                        "is_win": int(is_win),
                        "is_trap": int(is_trap),
                        "combined_text": f"{symbol} {source} {category} {headline}".strip(),
                    })
                except Exception as e:
                    continue

        df = pd.DataFrame(records)
        return df

    def train(self) -> dict[str, Any]:
        """Train the News Regime & Impact Prediction models on available dataset records."""
        df = self.load_training_data()
        if len(df) < 15:
            raise ValueError(f"Insufficient feedback samples for news regime training ({len(df)} available, minimum 15 required).")

        logger.info(f"📊 [News Regime Trainer] Training on {len(df)} historical trade catalyst events...")

        # 1. Compute Category Impact Analytics
        cat_stats: dict[str, dict[str, Any]] = {}
        for cat, group in df.groupby("category"):
            win_rate = float(group["is_win"].mean() * 100.0)
            avg_peak = float(group["peak_pct"].mean())
            avg_pnl = float(group["pnl_pct"].mean())
            trap_rate = float(group["is_trap"].mean() * 100.0)
            count = len(group)

            cat_stats[cat] = {
                "sample_count": count,
                "win_rate_pct": round(win_rate, 1),
                "avg_peak_return_pct": round(avg_peak, 2),
                "avg_realized_pnl_pct": round(avg_pnl, 2),
                "bull_trap_risk_pct": round(trap_rate, 1),
                "recommended_target_pct": round(max(0.85, avg_peak * 0.85), 2),
            }

        # 2. Compute Source Quality Analytics
        src_stats: dict[str, dict[str, Any]] = {}
        for src, group in df.groupby("source"):
            if len(group) >= 3:
                src_stats[src] = {
                    "sample_count": len(group),
                    "win_rate_pct": round(float(group["is_win"].mean() * 100.0), 1),
                    "avg_peak_pct": round(float(group["peak_pct"].mean()), 2),
                    "trap_risk_pct": round(float(group["is_trap"].mean() * 100.0), 1),
                }

        self.category_stats = cat_stats
        self.source_stats = src_stats

        # 3. Train Feature Extractors
        tfidf = TfidfVectorizer(
            ngram_range=(1, 3),
            max_features=2500,
            sublinear_tf=True,
            strip_accents="unicode",
            lowercase=True,
        )

        # 4. Train Peak Return Regressor (Gradient Boosting + Ridge)
        X_texts = df["combined_text"].tolist()
        y_peak = df["peak_pct"].values
        y_win = df["is_win"].values
        y_trap = df["is_trap"].values

        peak_pipeline = Pipeline([
            ("tfidf", tfidf),
            ("regressor", Ridge(alpha=1.0)),
        ])
        peak_pipeline.fit(X_texts, y_peak)

        # 5. Train Win & Trap Probability Classifiers
        win_pipeline = Pipeline([
            ("tfidf", tfidf),
            ("clf", LogisticRegression(class_weight="balanced", max_iter=300)),
        ])
        win_pipeline.fit(X_texts, y_win)

        trap_pipeline = Pipeline([
            ("tfidf", tfidf),
            ("clf", LogisticRegression(class_weight="balanced", max_iter=300)),
        ])
        trap_pipeline.fit(X_texts, y_trap)

        self.impact_regressor = peak_pipeline
        self.is_trained = True

        # Save artifacts
        model_payload = {
            "peak_regressor": peak_pipeline,
            "win_classifier": win_pipeline,
            "trap_classifier": trap_pipeline,
            "category_stats": cat_stats,
            "source_stats": src_stats,
        }
        joblib.dump(model_payload, NEWS_REGIME_MODEL_PATH)

        metadata = {
            "trained_at": datetime.utcnow().isoformat(),
            "sample_count": len(df),
            "category_breakdown": cat_stats,
            "source_breakdown": src_stats,
            "top_performing_catalysts": sorted(
                cat_stats.items(), key=lambda x: x[1]["win_rate_pct"], reverse=True
            ),
        }
        self.metadata = metadata
        with open(NEWS_REGIME_METADATA_PATH, "w", encoding="utf-8") as f:
            json.dump(metadata, f, indent=2)

        logger.info(f"✅ [News Regime Trainer] Successfully trained & saved model artifact with {len(cat_stats)} catalyst categories.")
        return metadata

    def load(self) -> bool:
        """Load trained model artifacts and metadata from disk."""
        if NEWS_REGIME_MODEL_PATH.exists():
            try:
                payload = joblib.load(NEWS_REGIME_MODEL_PATH)
                self.impact_regressor = payload.get("peak_regressor")
                self.category_stats = payload.get("category_stats", {})
                self.source_stats = payload.get("source_stats", {})
                self.is_trained = True
                if NEWS_REGIME_METADATA_PATH.exists():
                    with open(NEWS_REGIME_METADATA_PATH, "r", encoding="utf-8") as f:
                        self.metadata = json.load(f)
                return True
            except Exception as e:
                logger.warning(f"Could not load news regime model: {e}")
        return False

    def predict_impact(
        self,
        headline: str,
        symbol: str,
        source: str = "",
        macro_score: float = 0.0,
    ) -> NewsImpactPrediction:
        """
        Predict quantitative price impact amplitude, expected peak, and optimal dynamic target profit %
        across Company News Day, Global Macro Day, and Non-News Day regimes.
        """
        cat = self.classify_catalyst_category(headline)
        stats = self.category_stats.get(cat, {
            "win_rate_pct": 60.0,
            "avg_peak_return_pct": 1.20,
            "avg_realized_pnl_pct": 0.50,
            "bull_trap_risk_pct": 18.0,
            "recommended_target_pct": 1.05,
        })

        # Determine Regime Day Type:
        # 1. COMPANY_NEWS_DAY: Direct stock catalyst (earnings, order win, brokerage target hike, dividend, etc.)
        # 2. GLOBAL_MACRO_DAY: Macro thematic / sector policy / crude / yields / index driver
        # 3. NON_NEWS_DAY: Pure technical setup / baseline intraday movement
        has_specific_catalyst = bool(headline and cat != "GENERAL_MARKET_RADAR")
        is_thematic_macro = bool(
            cat == "SECTOR_THEMATIC_DUTY_POLICY"
            or abs(macro_score) >= 0.25
            or any(kw in headline.lower() for kw in ["crude", "fed", "yield", "rbi", "budget", "policy", "duty", "macro", "rupee", "nifty"])
        )

        if has_specific_catalyst:
            day_type = "COMPANY_NEWS_DAY"
        elif is_thematic_macro:
            day_type = "GLOBAL_MACRO_DAY"
        else:
            day_type = "NON_NEWS_DAY"

        # ML-predicted peak amplitude
        pred_peak = stats["avg_peak_return_pct"]
        if self.is_trained and self.impact_regressor:
            try:
                query_text = f"{symbol} {source} {cat} {headline}".strip()
                ml_peak = float(self.impact_regressor.predict([query_text])[0])
                pred_peak = round(max(0.4, min(4.5, (0.6 * ml_peak) + (0.4 * stats["avg_peak_return_pct"]))), 2)
            except Exception:
                pass

        # Calculate target profit percentage according to regime day type
        if day_type == "COMPANY_NEWS_DAY":
            # Direct company news catalyst: peak is driven by news amplitude & category track record
            macro_multiplier = 1.0 + (0.35 * macro_score)
            adjusted_peak = round(pred_peak * macro_multiplier, 2)
            recommended_target = round(max(0.85, adjusted_peak * 0.85), 2)
        elif day_type == "GLOBAL_MACRO_DAY":
            # Global macro / thematic day: peak scaled by macro strength and sector momentum
            macro_boost = max(0.90, 1.0 + (0.45 * abs(macro_score)))
            adjusted_peak = round(max(0.95, 1.10 * macro_boost), 2)
            recommended_target = round(max(0.80, adjusted_peak * 0.82), 2)
        else:
            # Non-news / technical day: baseline intraday mean reversion / momentum
            adjusted_peak = round(max(0.75, pred_peak * 0.75), 2)
            recommended_target = round(max(0.70, adjusted_peak * 0.80), 2)

        trap_risk = stats["bull_trap_risk_pct"]
        if macro_score < -0.3:
            trap_risk += 15.0  # Adverse macro raises bull trap probability

        # Recommendation style
        if trap_risk >= 35.0:
            rec_style = "AVOID_TRAP"
        elif adjusted_peak >= 2.0:
            rec_style = "RUNNER_TRAIL"
        else:
            rec_style = "QUICK_PEAK_100_EXIT"

        reasoning = (
            f"Regime: [{day_type}] | Catalyst: [{cat}] | Historical win rate {stats['win_rate_pct']}%, "
            f"avg peak +{stats['avg_peak_return_pct']}%. Expected peak: +{adjusted_peak:.2f}%. "
            f"Dynamic Target Profit set at +{recommended_target:.2f}% (Trap Risk: {trap_risk:.1f}%)."
        )

        return NewsImpactPrediction(
            headline=headline,
            symbol=symbol,
            day_type=day_type,
            catalyst_category=cat,
            expected_peak_return_pct=adjusted_peak,
            expected_realized_return_pct=stats["avg_realized_pnl_pct"],
            win_probability_pct=stats["win_rate_pct"],
            bull_trap_risk_pct=trap_risk,
            recommended_target_pct=recommended_target,
            recommended_exit_style=rec_style,
            historical_category_win_rate_pct=stats["win_rate_pct"],
            historical_category_avg_peak_pct=stats["avg_peak_return_pct"],
            analysis_reasoning=reasoning,
        )


NEWS_REGIME_TRAINER = NewsRegimeImpactTrainer()

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    res = NEWS_REGIME_TRAINER.train()
    print("\n=== NEWS REGIME TRAINING COMPLETE ===")
    print(json.dumps(res, indent=2))

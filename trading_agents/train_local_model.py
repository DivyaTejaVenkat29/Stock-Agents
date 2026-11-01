"""CLI Trainer for CPU-Optimized Local Catalyst Classifier.

Executes on Intel Core i5 laptops in < 5 seconds without requiring NVIDIA GPUs.
Usage:
    python trading_agents/train_local_model.py
"""

import sys
from pathlib import Path

# Ensure project root in sys.path
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from trading_agents.models.local_catalyst_classifier import LOCAL_CATALYST_MODEL


def main():
    print("=" * 70)
    print("🚀 CPU-Optimized Local Catalyst Model Trainer (Intel Core i5 Fast Path)")
    print("=" * 70)
    print("  • Architecture : Word/Char TF-IDF + Calibrated Multi-Model Ensemble")
    print("  • Target       : Genuine Catalyst Breakouts vs False News Bull Traps")
    print("  • Hardware     : Intel Core i5 (CPU-Native, Zero GPU Latency)")
    print("-" * 70)

    try:
        results = LOCAL_CATALYST_MODEL.train()
        print("\n🏆 Training Results:")
        print(f"  • Total Samples Trained : {results.get('sample_count')}")
        print(f"  • Train / Test Split    : {results.get('train_samples')} train / {results.get('test_samples')} test")
        print(f"  • Accuracy              : {results.get('accuracy_pct')}%")
        print(f"  • Weighted F1-Score     : {results.get('f1_weighted')}")
        print(f"  • Precision / Recall    : {results.get('precision_pct')}% / {results.get('recall_pct')}%")
        print(f"  • Training Time         : {results.get('training_duration_ms')} ms")
        print(f"  • Classes Recognized    : {results.get('classes')}")

        print("\n📈 Top Bullish Predictive Cues:")
        for cue in results.get("top_bullish_cues", [])[:6]:
            print(f"    🟢 {cue}")

        print("\n⚠️ Top Bull-Trap / False Signal Cues:")
        for cue in results.get("top_trap_cues", [])[:6]:
            print(f"    🔴 {cue}")

        # Quick Test Predictions
        print("\n🔍 Live Test Inferences:")
        test_cases = [
            ("RELIANCE.NS", "Reliance Industries Q3 net profit surges 24% YoY; record operating revenue"),
            ("SUNPHARMA.NS", "Sun Pharma receives USFDA approval for new specialty dermatology drug"),
            ("YESBANK.NS", "Generic market buzz on potential block deal rumors"),
        ]

        for sym, h in test_cases:
            pred = LOCAL_CATALYST_MODEL.predict(sym, h)
            print(f"  [{sym}] '{h[:50]}...'")
            print(f"   ↳ Action: {pred.predicted_action} | Confidence: {pred.confidence * 100:.1f}% | Verdict: {pred.verdict} | Trap Risk: {pred.trap_probability * 100:.1f}%\n")

        print("=" * 70)
        print("✅ Local Model Artifact saved to: trading_agents/models/catalyst_classifier.joblib")
        print("=" * 70)

    except Exception as e:
        print(f"❌ Training failed: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()

"""Test Utility to Verify Local Ollama Connectivity & Models (Optimized)."""

import json
import os
import sys
import time
from pathlib import Path
import requests

# Add project root to sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from trading_agents.config import CONFIG


def test_ollama(base_url: str = None, model: str = None):
    """Check Ollama status and test financial sentiment analysis locally."""
    url = base_url or os.getenv("OLLAMA_BASE_URL") or CONFIG.ollama_base_url or "http://localhost:11434"
    url = url.rstrip("/")

    print(f"\n🦙 Connecting to Ollama at: {url}...")

    # 1. Check if Ollama server is running
    try:
        tags_res = requests.get(f"{url}/api/tags", timeout=4)
        if tags_res.status_code != 200:
            print(f"❌ Ollama server responded with HTTP {tags_res.status_code}")
            return False

        models = [m["name"] for m in tags_res.json().get("models", [])]
        print(f"✅ Ollama is RUNNING! Found {len(models)} installed models:")
        for m in models:
            print(f"   • {m}")

        if not models:
            print("\n⚠️ No models downloaded in Ollama yet!")
            print("Run: `ollama pull deepseek-r1:14b` or `ollama pull deepseek-r1:8b`")
            return False

    except Exception as e:
        print(f"\n❌ Could not connect to Ollama at {url}!")
        print("Make sure Ollama is installed and running: https://ollama.com/download\n")
        return False

    # 2. Select model to test
    target_model = model or os.getenv("OLLAMA_MODEL") or CONFIG.ollama_model or models[0]
    print(f"\n🧪 Testing Sentiment Analysis with Ollama Model: [{target_model}]...")
    print("⏳ Loading model into memory & generating response (may take 10-30s on first run)...")

    test_company = "State Bank of India"
    test_symbol = "SBIN.NS"
    test_headline = "State Bank of India Q3 net profit rises 22% YoY to Rs 18,300 crore; Gross NPA drops to multi-year low of 2.1%."
    test_summary = "Robust loan book growth of 16% YoY across retail and corporate portfolios with net interest margins steady at 3.3%."

    prompt = f"""You are an elite quantitative analyst on Dalal Street.
Analyze the pre-market financial news for stock: {test_company} ({test_symbol}).

Headline: "{test_headline}"
Summary: "{test_summary}"

Output valid JSON only with keys:
- sentiment_score: float between -1.0 and +1.0
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental rationale (1 sentence)
- trade_action: "BUY" if sentiment_score >= 0.45, "SHORT" if sentiment_score <= -0.45, else "AVOID"
"""

    payload = {
        "model": target_model,
        "prompt": prompt,
        "stream": False,
        "format": "json",
        "options": {
            "temperature": 0.1,
            "num_predict": 300,
        },
    }

    start_time = time.time()
    try:
        # Generous timeout for local model loading into GPU/CPU
        res = requests.post(f"{url}/api/generate", json=payload, timeout=180)
        elapsed_sec = time.time() - start_time

        if res.status_code == 200:
            raw_text = res.json().get("response", "")
            if "</think>" in raw_text:
                raw_text = raw_text.split("</think>")[-1].strip()
            parsed = json.loads(raw_text)

            print(f"\n🚀 SUCCESS! Local Ollama Model [{target_model}] is LIVE ({elapsed_sec:.1f}s)")
            print("=" * 65)
            print(f"🦙 Model Used       : {target_model}")
            print(f"🏢 Stock Analyzed   : {test_company} ({test_symbol})")
            print(f"🎯 Sentiment Score : {parsed.get('sentiment_score'):+.2f} / 1.0")
            print(f"📈 Trade Action     : {parsed.get('trade_action')} (Confidence: {parsed.get('confidence_pct')}%)")
            print(f"🧠 Local Reasoning  : {parsed.get('reasoning')}")
            print(f"🔒 Privacy          : 100% Local & Offline (Zero Rate Limits)")
            print("=" * 65)
            return True
        else:
            print(f"❌ Ollama Generate Error (HTTP {res.status_code}): {res.text}")
            return False
    except Exception as e:
        print(f"❌ Ollama Generation Failed: {e}")
        return False


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Test local Ollama LLM integration")
    parser.add_argument("--url", help="Ollama Base URL (default http://localhost:11434)", default=None)
    parser.add_argument("--model", help="Ollama Model Name", default=None)
    args = parser.parse_args()

    test_ollama(base_url=args.url, model=args.model)

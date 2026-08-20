"""Test Utility using official Groq Python SDK, reading GROQ_API_KEY from .env."""

import json
import os
import sys
import time
from pathlib import Path

# Add project root to sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# Load .env file explicitly
env_path = PROJECT_ROOT / "trading_agents" / ".env"
if env_path.exists():
    with open(env_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip("\"'")
                if k not in os.environ:
                    os.environ[k] = v

from groq import Groq
from trading_agents.config import CONFIG


def test_groq_sdk(api_key: str = None, model: str = None):
    """Test live Groq API using key from trading_agents/.env."""
    key = api_key or os.getenv("GROQ_API_KEY") or CONFIG.groq_api_key

    if not key or not key.strip():
        print("\n❌ ERROR: No GROQ_API_KEY found in `trading_agents/.env`!")
        print("Please ensure `trading_agents/.env` has:")
        print("   GROQ_API_KEY=gsk_...\n")
        return False

    key = key.strip().strip("\"'")
    selected_model = model or os.getenv("GROQ_MODEL") or CONFIG.groq_model or "qwen/qwen3.6-27b"

    print(f"\n⚡ Initializing Groq SDK Client with Model: [{selected_model}]...")
    print(f"🔑 Key Detected from .env: {key[:8]}...{key[-4:] if len(key) > 12 else ''}")

    try:
        client = Groq(api_key=key)

        test_company = "Tata Motors"
        test_symbol = "TMCV.NS"
        test_headline = "Tata Motors Q3 net profit jumps 35% YoY; Jaguar Land Rover free cash flow reaches record 950 million GBP with strong order book."
        test_summary = "Global wholesale volumes increased 18% YoY with management maintaining strong FY25 EV and commercial vehicle margin outlook."

        prompt = f"""You are an elite quantitative analyst on Dalal Street.
Analyze the pre-market financial news for stock: {test_company} ({test_symbol}).

Headline: "{test_headline}"
Summary: "{test_summary}"

Evaluate the expected intraday price impact on NSE market open.
Output valid JSON only with keys:
- sentiment_score: float between -1.0 (extremely bearish) and +1.0 (extremely bullish)
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental rationale (1-2 sentences)
- trade_action: "BUY" if sentiment_score >= 0.45 and confidence >= 60, "SHORT" if sentiment_score <= -0.45 and confidence >= 60, else "AVOID"
"""

        start_time = time.time()
        completion = client.chat.completions.create(
            model=selected_model,
            messages=[
                {"role": "system", "content": "You are a quantitative financial sentiment model that strictly outputs JSON."},
                {"role": "user", "content": prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0.1,
        )
        elapsed_ms = int((time.time() - start_time) * 1000)

        raw_output = completion.choices[0].message.content
        if "</think>" in raw_output:
            raw_output = raw_output.split("</think>")[-1].strip()

        parsed = json.loads(raw_output)

        print(f"\n🚀 SUCCESS! Groq SDK is LIVE & LIGHTNING-FAST ({elapsed_ms} ms)")
        print("=" * 65)
        print(f"📊 Model Used       : {selected_model}")
        print(f"🏢 Stock Analyzed   : {test_company} ({test_symbol})")
        print(f"🎯 Sentiment Score : {parsed.get('sentiment_score'):+.2f} / 1.0")
        print(f"📈 Trade Action     : {parsed.get('trade_action')} (Confidence: {parsed.get('confidence_pct')}%)")
        print(f"🧠 LLM Reasoning    : {parsed.get('reasoning')}")
        print(f"⚡ Inference Speed  : {elapsed_ms} ms")
        print("=" * 65)
        return True

    except Exception as e:
        print(f"\n❌ Groq SDK Call Failed with model [{selected_model}]: {e}")
        # If model name failed, try auto-fallback to deepseek-r1-distill-llama-70b or openai/gpt-oss-120b
        if "model_not_found" in str(e) or "404" in str(e):
            print("\n🔄 Attempting auto-fallback to active Groq production models...")
            for fallback_model in ["deepseek-r1-distill-llama-70b", "openai/gpt-oss-120b", "llama-3.3-70b-specdec"]:
                try:
                    print(f"   Trying fallback model: [{fallback_model}]...")
                    completion = client.chat.completions.create(
                        model=fallback_model,
                        messages=[
                            {"role": "system", "content": "You are a quantitative financial sentiment model that strictly outputs JSON."},
                            {"role": "user", "content": prompt},
                        ],
                        response_format={"type": "json_object"},
                        temperature=0.1,
                    )
                    raw_output = completion.choices[0].message.content
                    if "</think>" in raw_output:
                        raw_output = raw_output.split("</think>")[-1].strip()
                    parsed = json.loads(raw_output)
                    print(f"\n🚀 SUCCESS! Fallback [{fallback_model}] is LIVE & WORKING!")
                    print(f"🎯 Sentiment Score : {parsed.get('sentiment_score'):+.2f} | Action: {parsed.get('trade_action')}")
                    print(f"🧠 Reasoning        : {parsed.get('reasoning')}")
                    return True
                except Exception as fb_err:
                    print(f"   Model {fallback_model} error: {fb_err}")

        return False


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Test Groq Python SDK from .env")
    parser.add_argument("--key", help="Groq API Key", default=None)
    parser.add_argument("--model", help="Model Name", default=None)
    args = parser.parse_args()

    test_groq_sdk(api_key=args.key, model=args.model)

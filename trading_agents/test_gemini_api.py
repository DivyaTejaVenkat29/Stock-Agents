"""Test Utility to Verify Google Gemini API Connectivity & Sentiment Output."""

import json
import os
import sys
import time
from pathlib import Path
import requests

# Add project root to path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from trading_agents.config import CONFIG


def test_gemini_connectivity(api_key: str = None, model: str = "gemini-1.5-flash"):
    """Test live Google Gemini API with a sample Indian financial catalyst headline."""
    key = api_key or CONFIG.gemini_api_key or os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")

    if not key or not key.strip():
        print("\n❌ ERROR: No GEMINI_API_KEY found!")
        print("Please add your key in `trading_agents/.env`:")
        print("   GEMINI_API_KEY=your_google_gemini_api_key_here")
        print("\nOr run with:")
        print("   python trading_agents/test_gemini_api.py --key YOUR_KEY\n")
        return False

    key = key.strip().strip("\"'")
    print(f"\n🔍 Testing Google Gemini API ({model})...")
    print(f"🔑 Key Detected: {key[:6]}...{key[-4:] if len(key) > 10 else ''}")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
    headers = {"Content-Type": "application/json"}

    test_company = "Reliance Industries"
    test_symbol = "RELIANCE.NS"
    test_headline = "Reliance Industries Q3 net profit surges 28% YoY to Rs 19,500 crore; Jio and Retail report all-time high EBITDA."
    test_summary = "Record performance across telecom and retail verticals with ARPU expansion and 15% YoY revenue growth."

    prompt = f"""You are an elite quantitative analyst on Dalal Street.
Analyze the financial catalyst news for stock: {test_company} ({test_symbol}).

Headline: "{test_headline}"
Summary: "{test_summary}"

Evaluate the expected intraday price impact on NSE market open.
Output valid JSON only with keys:
- sentiment_score: float between -1.0 (extremely bearish) and +1.0 (extremely bullish)
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental rationale (1-2 sentences)
- trade_action: "BUY" if sentiment_score >= 0.45 and confidence >= 60, "SHORT" if sentiment_score <= -0.45 and confidence >= 60, else "AVOID"
"""

    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "response_mime_type": "application/json",
            "temperature": 0.1,
        },
    }

    start_time = time.time()
    try:
        response = requests.post(url, headers=headers, json=payload, timeout=15)
        elapsed_ms = int((time.time() - start_time) * 1000)

        if response.status_code == 200:
            res_data = response.json()
            raw_text = res_data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(raw_text)

            print(f"\n✅ SUCCESS! Google Gemini API is LIVE & WORKING ({elapsed_ms} ms)")
            print("=" * 65)
            print(f"📊 Stock Analyzed   : {test_company} ({test_symbol})")
            print(f"🎯 Sentiment Score : {parsed.get('sentiment_score'):+.2f} / 1.0")
            print(f"📈 Trade Action     : {parsed.get('trade_action')} (Confidence: {parsed.get('confidence_pct')}%)")
            print(f"🧠 LLM Reasoning    : {parsed.get('reasoning')}")
            print("=" * 65)
            return True
        else:
            print(f"\n❌ Google Gemini API Error (HTTP {response.status_code}):")
            print(response.text)
            return False

    except Exception as e:
        print(f"\n❌ Request Connection Failed: {e}")
        return False


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Test Google Gemini API connectivity")
    parser.add_argument("--key", help="Google Gemini API Key", default=None)
    parser.add_argument("--model", help="Gemini Model Name", default="gemini-1.5-flash")
    args = parser.parse_args()

    test_gemini_connectivity(api_key=args.key, model=args.model)

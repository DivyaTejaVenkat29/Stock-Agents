"""Google Gemini API Test Runner for backend folder."""

import sys
from pathlib import Path

# Add project root to sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from trading_agents.test_gemini_api import test_gemini_connectivity

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Test Google Gemini API connectivity")
    parser.add_argument("--key", help="Google Gemini API Key", default=None)
    parser.add_argument("--model", help="Gemini Model Name", default="gemini-1.5-flash")
    args = parser.parse_args()

    test_gemini_connectivity(api_key=args.key, model=args.model)

"""Groq SDK Test Runner for backend folder, reading GROQ_API_KEY from .env."""

import sys
from pathlib import Path

# Add project root to sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from trading_agents.test_groq_api import test_groq_sdk

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Test Groq Python SDK from .env")
    parser.add_argument("--key", help="Groq API Key", default=None)
    parser.add_argument("--model", help="Model Name", default=None)
    args = parser.parse_args()

    test_groq_sdk(api_key=args.key, model=args.model)

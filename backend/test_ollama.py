"""Ollama Test Runner for backend folder."""

import sys
from pathlib import Path

# Add project root to sys.path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from trading_agents.test_ollama import test_ollama

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Test local Ollama LLM integration")
    parser.add_argument("--url", help="Ollama Base URL (default http://localhost:11434)", default=None)
    parser.add_argument("--model", help="Ollama Model Name", default=None)
    args = parser.parse_args()

    test_ollama(base_url=args.url, model=args.model)

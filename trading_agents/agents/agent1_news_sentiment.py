"""Agent 1: Pre-Market Real-Time News Ingestion & Stock-Wise Sentiment Agent."""

import json
import logging
from datetime import datetime
from typing import Any, Optional
import requests

from trading_agents.config import CONFIG
from trading_agents.database import NewsEvent, SentimentConviction, get_db_session
from trading_agents.scrapers.news_scraper import PreMarketNewsScraper

logger = logging.getLogger("trading_agents.agent1")


class PreMarketSentimentAgent:
    """
    Agent 1: Ingests 100% real-time live financial news from RSS feeds and yfinance,
    extracts stock entities, evaluates financial sentiment with reasoning, and filters for actionable signals.
    """

    def __init__(self):
        self.scraper = PreMarketNewsScraper()

    def run(self, custom_news: Optional[list[dict[str, Any]]] = None) -> list[NewsEvent]:
        """
        Execute Agent 1 pipeline on 100% live real-time news:
        1. Ingest real-time financial articles
        2. Analyze sentiment using LLM / Quant rule engine
        3. Save to database
        4. Return filtered high-conviction actionable signals
        """
        logger.info("⚡ [Agent 1] Starting Real-Time Live News Ingestion & Sentiment Analysis...")

        # 1. Ingest 100% live news
        news_items = custom_news if custom_news is not None else self.scraper.scrape_all_sources()

        if not news_items:
            logger.warning("[Agent 1] No live stock news items matched at this moment.")
            return []

        saved_events: list[NewsEvent] = []
        seen_headlines: set[str] = set()

        # 2. Analyze sentiment for each live news item (deduplicated)
        with get_db_session() as db:
            # Query recent headlines from DB to avoid inserting duplicates across runs
            recent_headlines = {
                h[0] for h in db.query(NewsEvent.headline).order_by(NewsEvent.created_at.desc()).limit(300).all()
            }

            for item in news_items:
                h_text = item["headline"].strip()
                if h_text in seen_headlines or h_text in recent_headlines:
                    continue
                seen_headlines.add(h_text)

                analysis = self.analyze_sentiment(
                    headline=item["headline"],
                    summary=item.get("summary", ""),
                    symbol=item["symbol"],
                    company_name=item["company_name"],
                )

                event = NewsEvent(
                    source=item["source"],
                    headline=item["headline"],
                    summary=item.get("summary", ""),
                    url=item.get("url", ""),
                    published_at=item.get("published_at", datetime.utcnow()),
                    symbol=item["symbol"],
                    company_name=item["company_name"],
                    sector=item.get("sector", "General"),
                    sentiment_score=analysis["sentiment_score"],
                    conviction=analysis["conviction"],
                    confidence_pct=analysis["confidence_pct"],
                    reasoning=analysis["reasoning"],
                    trade_action=analysis["trade_action"],
                    processed_for_order=False,
                )
                db.add(event)
                saved_events.append(event)

            if saved_events:
                db.flush()
                for ev in saved_events:
                    db.refresh(ev)

        actionable = [e for e in saved_events if e.trade_action in ["BUY", "SHORT"]]
        logger.info(
            f"✅ [Agent 1] Processed {len(saved_events)} live news items. Found {len(actionable)} high-conviction signals."
        )
        return saved_events

    def analyze_sentiment(
        self, headline: str, summary: str, symbol: str, company_name: str
    ) -> dict[str, Any]:
        """
        Evaluate financial sentiment for a specific Indian stock using:
        1. Local Ollama (if OLLAMA_MODEL configured) - 100% Free, Unlimited, Offline
        2. Groq High-Speed Cloud API (if GROQ_API_KEY configured)
        3. Google Gemini API (if GEMINI_API_KEY configured)
        4. OpenAI API (if OPENAI_API_KEY configured)
        5. Built-in Dalal Street Quant NLP Engine (zero-cost, deterministic fallback)
        """
        # Option 1: Local Ollama (Zero rate limits, runs offline)
        if CONFIG.ollama_model:
            try:
                return self._call_ollama_llm(headline, summary, symbol, company_name)
            except Exception as e:
                logger.warning(f"Ollama sentiment call failed: {e}. Falling back...")

        # Option 2: Groq Ultra-Fast API
        if CONFIG.groq_api_key:
            try:
                return self._call_groq_llm(headline, summary, symbol, company_name)
            except Exception as e:
                logger.warning(f"Groq sentiment call failed: {e}. Falling back...")

        # Option 3: Google Gemini API
        if CONFIG.gemini_api_key:
            try:
                return self._call_gemini_llm(headline, summary, symbol, company_name)
            except Exception as e:
                logger.warning(f"Gemini sentiment call failed: {e}. Falling back...")

        # Option 4: OpenAI API
        if CONFIG.openai_api_key:
            try:
                return self._call_openai_llm(headline, summary, symbol, company_name)
            except Exception as e:
                logger.warning(f"OpenAI sentiment call failed: {e}. Falling back...")

        # Option 5: Built-in Quant NLP Engine
        return self._quant_rule_engine(headline, summary, symbol, company_name)

    def _call_ollama_llm(
        self, headline: str, summary: str, symbol: str, company_name: str
    ) -> dict[str, Any]:
        """Query local Ollama instance (e.g. deepseek-r1:14b, llama3.1:8b, qwen2.5:14b)."""
        url = f"{CONFIG.ollama_base_url.rstrip('/')}/api/generate"
        prompt = f"""You are an elite quantitative analyst on Dalal Street.
Analyze the pre-market financial news for stock: {company_name} ({symbol}).

Headline: "{headline}"
Summary: "{summary}"

Evaluate the expected intraday price impact on NSE market open.
Output valid JSON only with keys:
- sentiment_score: float between -1.0 (extremely bearish) and +1.0 (extremely bullish)
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental rationale (1-2 sentences)
- trade_action: "BUY" if sentiment_score >= 0.45 and confidence >= 60, "SHORT" if sentiment_score <= -0.45 and confidence >= 60, else "AVOID"
"""
        payload = {
            "model": CONFIG.ollama_model,
            "prompt": prompt,
            "stream": False,
            "format": "json",
            "options": {
                "temperature": 0.1,
                "num_predict": 300,
            },
        }
        res = requests.post(url, json=payload, timeout=180)
        if res.status_code == 200:
            raw_text = res.json().get("response", "")
            if "</think>" in raw_text:
                raw_text = raw_text.split("</think>")[-1].strip()
            parsed = json.loads(raw_text)
            score = float(parsed.get("sentiment_score", 0.0))
            conf = float(parsed.get("confidence_pct", 75.0))
            action = parsed.get("trade_action", "AVOID")
            conviction = self._score_to_conviction(score)
            return {
                "sentiment_score": round(score, 3),
                "conviction": conviction,
                "confidence_pct": round(conf, 1),
                "reasoning": parsed.get("reasoning", f"Ollama {CONFIG.ollama_model} assessment"),
                "trade_action": action,
            }
        raise RuntimeError(f"Ollama HTTP {res.status_code}: {res.text}")

    def _call_groq_llm(
        self, headline: str, summary: str, symbol: str, company_name: str
    ) -> dict[str, Any]:
        """Query Groq ultra-low latency inference engine using Groq SDK client."""
        from groq import Groq

        model = CONFIG.groq_model or "openai/gpt-oss-120b"
        client = Groq(api_key=CONFIG.groq_api_key.strip(), max_retries=0)
        prompt = f"""You are an elite quantitative analyst on Dalal Street.
Analyze the pre-market financial news for stock: {company_name} ({symbol}).

Headline: "{headline}"
Summary: "{summary}"

Evaluate the expected intraday price impact on NSE market open.
Output valid JSON only with keys:
- sentiment_score: float between -1.0 (extremely bearish) and +1.0 (extremely bullish)
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental rationale (1-2 sentences)
- trade_action: "BUY" if sentiment_score >= 0.45 and confidence >= 60, "SHORT" if sentiment_score <= -0.45 and confidence >= 60, else "AVOID"
"""
        try:
            completion = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": "You are a quantitative financial sentiment model that strictly outputs JSON."},
                    {"role": "user", "content": prompt},
                ],
                response_format={"type": "json_object"},
                temperature=0.1,
            )
            raw_text = completion.choices[0].message.content
            if "</think>" in raw_text:
                raw_text = raw_text.split("</think>")[-1].strip()
            parsed = json.loads(raw_text)
            score = float(parsed.get("sentiment_score", 0.0))
            conf = float(parsed.get("confidence_pct", 75.0))
            action = parsed.get("trade_action", "AVOID")
            conviction = self._score_to_conviction(score)
            return {
                "sentiment_score": round(score, 3),
                "conviction": conviction,
                "confidence_pct": round(conf, 1),
                "reasoning": parsed.get("reasoning", f"Groq {model} catalyst assessment"),
                "trade_action": action,
            }
        except Exception as e:
            err_str = str(e)
            # If rate-limited (429), immediately fall back to Quant NLP engine without hanging
            if "429" in err_str or "rate_limit" in err_str.lower():
                return self._quant_rule_engine(headline, summary, symbol, company_name)
            
            # If model not found, try openai/gpt-oss-120b or openai/gpt-oss-20b
            if "model_not_found" in err_str or "404" in err_str:
                for alt in ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.6-27b"]:
                    if alt != model:
                        try:
                            completion = client.chat.completions.create(
                                model=alt,
                                messages=[
                                    {"role": "system", "content": "You are a quantitative financial sentiment model that strictly outputs JSON."},
                                    {"role": "user", "content": prompt},
                                ],
                                response_format={"type": "json_object"},
                                temperature=0.1,
                            )
                            raw_text = completion.choices[0].message.content
                            if "</think>" in raw_text:
                                raw_text = raw_text.split("</think>")[-1].strip()
                            parsed = json.loads(raw_text)
                            return {
                                "sentiment_score": round(float(parsed.get("sentiment_score", 0.0)), 3),
                                "conviction": self._score_to_conviction(float(parsed.get("sentiment_score", 0.0))),
                                "confidence_pct": round(float(parsed.get("confidence_pct", 75.0)), 1),
                                "reasoning": parsed.get("reasoning", f"Groq {alt} catalyst assessment"),
                                "trade_action": parsed.get("trade_action", "AVOID"),
                            }
                        except Exception:
                            pass

            return self._quant_rule_engine(headline, summary, symbol, company_name)

    def _call_gemini_llm(
        self, headline: str, summary: str, symbol: str, company_name: str
    ) -> dict[str, Any]:
        """Query Google Gemini API directly."""
        model_name = "gemini-1.5-flash"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={CONFIG.gemini_api_key}"
        headers = {"Content-Type": "application/json"}
        prompt = f"""You are an elite quantitative analyst on Dalal Street.
Analyze the pre-market financial news for stock: {company_name} ({symbol}).

Headline: "{headline}"
Summary: "{summary}"

Evaluate the expected intraday price impact on NSE market open.
Output valid JSON only with keys:
- sentiment_score: float between -1.0 (extremely bearish) and +1.0 (extremely bullish)
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental rationale (1-2 sentences)
- trade_action: "BUY" if sentiment_score >= 0.45 and confidence >= 60, "SHORT" if sentiment_score <= -0.45 and confidence >= 60, else "AVOID"
"""
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"response_mime_type": "application/json", "temperature": 0.1},
        }
        res = requests.post(url, headers=headers, json=payload, timeout=12)
        if res.status_code == 200:
            data = res.json()["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(data)
            score = float(parsed.get("sentiment_score", 0.0))
            conf = float(parsed.get("confidence_pct", 70.0))
            action = parsed.get("trade_action", "AVOID")
            conviction = self._score_to_conviction(score)
            return {
                "sentiment_score": round(score, 3),
                "conviction": conviction,
                "confidence_pct": round(conf, 1),
                "reasoning": parsed.get("reasoning", "Gemini catalyst assessment"),
                "trade_action": action,
            }
        raise RuntimeError(f"Gemini HTTP {res.status_code}: {res.text}")

    def _call_openai_llm(
        self, headline: str, summary: str, symbol: str, company_name: str
    ) -> dict[str, Any]:
        """Query LLM via OpenAI API."""
        url = "https://api.openai.com/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {CONFIG.openai_api_key}",
            "Content-Type": "application/json",
        }
        prompt = f"""You are an elite quantitative analyst on Dalal Street.
Analyze the pre-market financial news for stock: {company_name} ({symbol}).

Headline: "{headline}"
Summary: "{summary}"

Evaluate the expected intraday price impact on NSE market open.
Output valid JSON only with keys:
- sentiment_score: float between -1.0 (extremely bearish) and +1.0 (extremely bullish)
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental rationale (1-2 sentences)
- trade_action: "BUY" if sentiment_score >= 0.45 and confidence >= 60, "SHORT" if sentiment_score <= -0.45 and confidence >= 60, else "AVOID"
"""
        payload = {
            "model": CONFIG.llm_model,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
        }
        res = requests.post(url, headers=headers, json=payload, timeout=12)
        if res.status_code == 200:
            data = res.json()["choices"][0]["message"]["content"]
            parsed = json.loads(data)
            score = float(parsed.get("sentiment_score", 0.0))
            conf = float(parsed.get("confidence_pct", 70.0))
            action = parsed.get("trade_action", "AVOID")
            conviction = self._score_to_conviction(score)
            return {
                "sentiment_score": round(score, 3),
                "conviction": conviction,
                "confidence_pct": round(conf, 1),
                "reasoning": parsed.get("reasoning", "LLM market catalyst assessment"),
                "trade_action": action,
            }
        raise RuntimeError(f"OpenAI HTTP {res.status_code}: {res.text}")

    def _quant_rule_engine(
        self, headline: str, summary: str, symbol: str, company_name: str
    ) -> dict[str, Any]:
        """Deterministic Quant NLP dictionary scoring specifically tuned for Indian market catalysts."""
        text = f"{headline} {summary}".lower()

        bullish_weights = {
            "q1 net profit up": 0.85, "q2 net profit up": 0.85, "q3 net profit up": 0.85, "q4 net profit up": 0.85,
            "profit jump": 0.80, "profit surge": 0.85, "profit rise": 0.70, "profit up": 0.75, "grows": 0.60,
            "beat estimate": 0.75, "beats estimate": 0.75, "bag order": 0.75, "bags order": 0.75,
            "win contract": 0.75, "wins contract": 0.75, "awarded project": 0.70, "fda approval": 0.85,
            "usfda clears": 0.80, "target price raised": 0.65, "upgrade to buy": 0.75, "retains buy": 0.70,
            "rebound": 0.65, "strong margin": 0.60, "dividend declared": 0.50, "block deal buy": 0.55,
            "rally": 0.60, "52-week high": 0.70, "order book robust": 0.70, "expansion": 0.50, "growth": 0.55,
        }

        bearish_weights = {
            "q1 net profit down": -0.85, "q2 net profit down": -0.85, "q3 net profit down": -0.85, "q4 net profit down": -0.85,
            "profit plunge": -0.85, "profit drop": -0.70, "profit fall": -0.70, "profit sink": -0.80, "profit down": -0.75,
            "tumble": -0.80, "slips": -0.65, "sinks": -0.80, "miss estimate": -0.75, "misses estimate": -0.75,
            "fda warning letter": -0.90, "usfda observation": -0.75, "downgrade to sell": -0.80, "target price cut": -0.65,
            "margin contraction": -0.60, "sebi notice": -0.85, "sebi bar": -0.90, "tax notice": -0.70,
            "ceo resign": -0.65, "default": -0.95, "loss widen": -0.80, "weak guidance": -0.75, "strike": -0.55,
        }

        score = 0.0
        reasons = []

        for phrase, weight in bullish_weights.items():
            if phrase in text:
                score += weight
                reasons.append(f"Positive catalyst: '{phrase}' (+{weight})")

        for phrase, weight in bearish_weights.items():
            if phrase in text:
                score += weight
                reasons.append(f"Negative catalyst: '{phrase}' ({weight})")

        score = max(-1.0, min(1.0, score))
        confidence = min(95.0, 50.0 + len(reasons) * 20.0) if reasons else 50.0

        action = "AVOID"
        if score >= CONFIG.high_conviction_buy_threshold and confidence >= CONFIG.min_confidence_pct:
            action = "BUY"
        elif score <= CONFIG.high_conviction_short_threshold and confidence >= CONFIG.min_confidence_pct:
            action = "SHORT"

        reasoning_text = (
            " | ".join(reasons)
            if reasons
            else f"Real-time news coverage for {company_name}; insufficient conviction for direct pre-market execution."
        )

        return {
            "sentiment_score": round(score, 3),
            "conviction": self._score_to_conviction(score),
            "confidence_pct": round(confidence, 1),
            "reasoning": reasoning_text,
            "trade_action": action,
        }

    def _score_to_conviction(self, score: float) -> str:
        if score >= 0.60:
            return SentimentConviction.HIGH_POSITIVE.value
        elif score >= 0.25:
            return SentimentConviction.MODERATE_POSITIVE.value
        elif score <= -0.60:
            return SentimentConviction.HIGH_NEGATIVE.value
        elif score <= -0.25:
            return SentimentConviction.MODERATE_NEGATIVE.value
        return SentimentConviction.NEUTRAL.value

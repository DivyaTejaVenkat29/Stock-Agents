"""Agent 1: Pre-Market Real-Time News Ingestion & Stock-Wise Sentiment Agent."""

import json
import logging
from datetime import datetime
from typing import Any, Optional
import requests

from trading_agents.config import CONFIG
from trading_agents.database import (
    NewsEvent,
    SentimentConviction,
    get_db_session,
)
from trading_agents.scrapers.news_scraper import PreMarketNewsScraper
from trading_agents.scrapers.macro_scraper import MACRO_SCRAPER, GlobalMacroRegime
from trading_agents.agents.feedback_engine import FEEDBACK_ENGINE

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

        # 1. Fetch Live Global Macro Climate
        macro_regime = MACRO_SCRAPER.get_global_macro_regime()

        # 2. Ingest 100% live news
        news_items = custom_news if custom_news is not None else self.scraper.scrape_all_sources()

        if not news_items:
            logger.warning("[Agent 1] No live stock news items matched at this moment.")
            return []

        saved_events: list[NewsEvent] = []
        seen_headlines: set[str] = set()

        # 3. Analyze sentiment for each live news item (deduplicated & macro-aware)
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
                    macro_regime=macro_regime,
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
            f"✅ [Agent 1] Processed {len(saved_events)} live news items under Global Macro: {macro_regime.regime_label} ({macro_regime.macro_score:+.2f}). Found {len(actionable)} high-conviction signals."
        )
        return saved_events

    def analyze_sentiment(
        self,
        headline: str,
        summary: str,
        symbol: str,
        company_name: str,
        macro_regime: Optional[GlobalMacroRegime] = None,
    ) -> dict[str, Any]:
        """
        Evaluate financial sentiment for a specific Indian stock against the Global Macro backdrop.
        """
        # Option 1: Local Ollama (Zero rate limits, runs offline)
        if CONFIG.ollama_model:
            try:
                return self._call_ollama_llm(headline, summary, symbol, company_name, macro_regime)
            except Exception as e:
                logger.warning(f"Ollama sentiment call failed: {e}. Falling back...")

        # Option 2: Groq Ultra-Fast API
        if CONFIG.groq_api_key:
            try:
                return self._call_groq_llm(headline, summary, symbol, company_name, macro_regime)
            except Exception as e:
                logger.warning(f"Groq sentiment call failed: {e}. Falling back...")

        # Option 3: Google Gemini API
        if CONFIG.gemini_api_key:
            try:
                return self._call_gemini_llm(headline, summary, symbol, company_name, macro_regime)
            except Exception as e:
                logger.warning(f"Gemini sentiment call failed: {e}. Falling back...")

        # Option 4: OpenAI API
        if CONFIG.openai_api_key:
            try:
                return self._call_openai_llm(headline, summary, symbol, company_name, macro_regime)
            except Exception as e:
                logger.warning(f"OpenAI sentiment call failed: {e}. Falling back...")

        # Option 5: Built-in Quant NLP Engine
        return self._quant_rule_engine(headline, summary, symbol, company_name, macro_regime)

    def _call_groq_llm(
        self,
        headline: str,
        summary: str,
        symbol: str,
        company_name: str,
        macro_regime: Optional[GlobalMacroRegime] = None,
    ) -> dict[str, Any]:
        """Query Groq ultra-low latency inference engine using Groq SDK client with DPO feedback integration."""
        from groq import Groq

        model = CONFIG.groq_model or "openai/gpt-oss-120b"
        client = Groq(api_key=CONFIG.groq_api_key.strip(), max_retries=0)

        macro_block = ""
        macro_score = macro_regime.macro_score if macro_regime else 0.0
        regime_label = macro_regime.regime_label if macro_regime else "NEUTRAL"

        if macro_regime:
            macro_block = f"""
GLOBAL MACROECONOMIC CLIMATE:
- Global Regime: {regime_label} (Macro Beta Score: {macro_score:+.2f})
- US Indices: {macro_regime.us_market_change_pct:+.2f}% | Brent Crude: ${macro_regime.crude_oil_price:.2f}/bbl ({macro_regime.crude_oil_change_pct:+.2f}%)
- Macro Drivers: {macro_regime.macro_summary}
"""

        # Dynamic Threshold Scaling based on Global Macro Climate
        if macro_score < -0.15:
            # BEARISH MACRO: High bar for BUY (0.70+), Lower bar for SHORT (-0.30)
            buy_thresh, short_thresh = 0.70, -0.30
        elif macro_score > 0.15:
            # BULLISH MACRO: Normal bar for BUY (0.45), High bar for SHORT (-0.65)
            buy_thresh, short_thresh = 0.45, -0.65
        else:
            # NEUTRAL MACRO: Balanced
            buy_thresh, short_thresh = 0.50, -0.45

        # Dynamic Feedback Memory Retrieval (Past Traps & Confirmed Wins)
        feedback_context = FEEDBACK_ENGINE.retrieve_dynamic_feedback_context(symbol, headline)

        prompt = f"""You are an elite quantitative hedge fund analyst on Dalal Street.
Analyze the pre-market financial catalyst for Indian stock: {company_name} ({symbol}) in the context of the current global macro regime.
{macro_block}
COMPANY CATALYST:
Headline: "{headline}"
Summary: "{summary}"

DYNAMIC DPO FEEDBACK & PAST DALAL STREET TRAP LESSONS:
{feedback_context}

DECISION GUIDELINES:
1. Output valid JSON only:
- sentiment_score: float between -1.0 (extremely bearish) and +1.0 (extremely bullish)
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental & macro rationale (1-2 sentences)
- trade_action: "BUY" if sentiment_score >= {buy_thresh} and confidence >= 60, "SHORT" if sentiment_score <= {short_thresh} and confidence >= 60, else "AVOID"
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

            # Fallback check against dynamic thresholds
            if action == "BUY" and score < buy_thresh:
                action = "AVOID"
            elif action == "SHORT" and score > short_thresh:
                action = "AVOID"

            conviction = self._score_to_conviction(score)
            return {
                "sentiment_score": round(score, 3),
                "conviction": conviction,
                "confidence_pct": round(conf, 1),
                "reasoning": parsed.get("reasoning", f"Groq {model} macro assessment"),
                "trade_action": action,
            }
        except Exception as e:
            logger.debug(f"Groq API error: {e}. Falling back to Quant NLP engine...")
            return self._quant_rule_engine(headline, summary, symbol, company_name, macro_regime)

    def _call_ollama_llm(
        self,
        headline: str,
        summary: str,
        symbol: str,
        company_name: str,
        macro_regime: Optional[GlobalMacroRegime] = None,
    ) -> dict[str, Any]:
        """Query local Ollama instance with dynamic feedback injection."""
        url = "http://localhost:11434/api/generate"
        feedback_context = FEEDBACK_ENGINE.retrieve_dynamic_feedback_context(symbol, headline)
        macro_desc = f"Global Macro: {macro_regime.regime_label} ({macro_regime.macro_score:+.2f})" if macro_regime else ""

        prompt = f"""You are a quantitative financial sentiment model for Indian stocks on Dalal Street.
Analyze pre-market news for: {company_name} ({symbol}).
{macro_desc}
Headline: "{headline}"
Summary: "{summary}"

HISTORICAL TRADE FEEDBACK & TRAP LESSONS:
{feedback_context}

Output valid JSON only with keys:
- sentiment_score: float between -1.0 and +1.0
- confidence_pct: float between 0 and 100
- reasoning: brief fundamental rationale
- trade_action: "BUY", "SHORT", or "AVOID"
"""
        payload = {
            "model": CONFIG.ollama_model,
            "prompt": prompt,
            "stream": False,
            "format": "json",
        }
        res = requests.post(url, json=payload, timeout=15)
        if res.status_code == 200:
            parsed = json.loads(res.json().get("response", "{}"))
            score = float(parsed.get("sentiment_score", 0.0))
            conf = float(parsed.get("confidence_pct", 70.0))
            action = parsed.get("trade_action", "AVOID")
            conviction = self._score_to_conviction(score)
            return {
                "sentiment_score": round(score, 3),
                "conviction": conviction,
                "confidence_pct": round(conf, 1),
                "reasoning": parsed.get("reasoning", f"Ollama {CONFIG.ollama_model} assessment"),
                "trade_action": action,
            }
        raise RuntimeError(f"Ollama returned HTTP {res.status_code}: {res.text}")

    def _call_gemini_llm(
        self,
        headline: str,
        summary: str,
        symbol: str,
        company_name: str,
        macro_regime: Optional[GlobalMacroRegime] = None,
    ) -> dict[str, Any]:
        """Query Google Gemini API directly with dynamic feedback injection."""
        model_name = "gemini-1.5-flash"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={CONFIG.gemini_api_key}"
        headers = {"Content-Type": "application/json"}
        feedback_context = FEEDBACK_ENGINE.retrieve_dynamic_feedback_context(symbol, headline)
        macro_desc = f"Global Macro: {macro_regime.regime_label} ({macro_regime.macro_score:+.2f})" if macro_regime else ""

        prompt = f"""You are an elite quantitative analyst on Dalal Street.
Analyze the pre-market financial news for stock: {company_name} ({symbol}).
{macro_desc}
Headline: "{headline}"
Summary: "{summary}"

HISTORICAL FEEDBACK & PAST DALAL STREET TRAP LESSONS:
{feedback_context}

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
        self,
        headline: str,
        summary: str,
        symbol: str,
        company_name: str,
        macro_regime: Optional[GlobalMacroRegime] = None,
    ) -> dict[str, Any]:
        """Query LLM via OpenAI API with dynamic feedback injection."""
        url = "https://api.openai.com/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {CONFIG.openai_api_key}",
            "Content-Type": "application/json",
        }
        feedback_context = FEEDBACK_ENGINE.retrieve_dynamic_feedback_context(symbol, headline)
        macro_desc = f"Global Macro: {macro_regime.regime_label} ({macro_regime.macro_score:+.2f})" if macro_regime else ""

        prompt = f"""You are an elite quantitative analyst on Dalal Street.
Analyze the pre-market financial news for stock: {company_name} ({symbol}).
{macro_desc}
Headline: "{headline}"
Summary: "{summary}"

HISTORICAL FEEDBACK & PAST DALAL STREET TRAP LESSONS:
{feedback_context}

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
        self,
        headline: str,
        summary: str,
        symbol: str,
        company_name: str,
        macro_regime: Optional[GlobalMacroRegime] = None,
    ) -> dict[str, Any]:
        """Empirically calibrated Quant NLP scoring incorporating closed-loop feedback weights & symbol reliability."""
        text = f"{headline} {summary}".lower()

        # 1. Retrieve dynamically calibrated weights from Feedback Engine
        bullish_weights, bearish_weights = FEEDBACK_ENGINE.get_calibrated_keyword_weights()
        sym_profile = FEEDBACK_ENGINE.get_symbol_profile(symbol)

        score = 0.0
        reasons = []

        for phrase, weight in bullish_weights.items():
            if phrase in text:
                score += weight
                reasons.append(f"Positive catalyst: '{phrase}' ({weight:+.2f})")

        for phrase, weight in bearish_weights.items():
            if phrase in text:
                score += weight
                reasons.append(f"Negative catalyst: '{phrase}' ({weight:+.2f})")

        # 2. Blend with Global Macro Beta Regime (70% Company Catalyst + 30% Macro Climate)
        macro_score = macro_regime.macro_score if macro_regime else 0.0
        if macro_regime:
            score = round(score * 0.70 + macro_score * 0.30, 3)
            reasons.append(f"Global Macro [{macro_regime.regime_label}]: {macro_score:+.2f}")

        # 3. Apply Symbol-Level Empirical Feedback Penalty if available
        if sym_profile and sym_profile.penalty_multiplier != 1.0:
            original_score = score
            score = round(score * sym_profile.penalty_multiplier, 3)
            reasons.append(
                f"Historical Feedback [{sym_profile.risk_tier}]: Win Rate {sym_profile.win_rate_pct}% "
                f"({sym_profile.wins}W/{sym_profile.losses}L) -> Sentiment scaled by {sym_profile.penalty_multiplier:.2f}x"
            )

        score = max(-1.0, min(1.0, score))
        confidence = min(95.0, 50.0 + len(reasons) * 15.0) if reasons else 50.0

        # Dynamic Threshold Scaling based on Global Macro Climate
        if macro_score < -0.15:
            buy_thresh, short_thresh = 0.70, -0.30
        elif macro_score > 0.15:
            buy_thresh, short_thresh = 0.45, -0.65
        else:
            buy_thresh, short_thresh = 0.50, -0.45

        # 4. Elevated scrutiny for severe trap risk symbols
        if sym_profile and sym_profile.risk_tier == "SEVERE_TRAP_RISK":
            buy_thresh = max(buy_thresh, 0.70)
            reasons.append(f"⚠️ High Trap Risk: Raised BUY threshold to {buy_thresh:.2f}")

        action = "AVOID"
        if score >= buy_thresh and confidence >= CONFIG.min_confidence_pct:
            action = "BUY"
        elif score <= short_thresh and confidence >= CONFIG.min_confidence_pct:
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

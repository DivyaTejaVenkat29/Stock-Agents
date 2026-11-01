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
from trading_agents.scrapers.brokerage_scraper import BROKERAGE_SCRAPER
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

            # -------------------------------------------------------------
            # 🌐 Native Technical Pattern Radar: Live V-Shape Reversal Ingestion
            # -------------------------------------------------------------
            pattern_events = self._ingest_v_shape_pattern_catalysts(db, recent_headlines)
            saved_events.extend(pattern_events)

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
        result = None
        # Option 1: Local Ollama (Zero rate limits, runs offline)
        if CONFIG.ollama_model:
            try:
                result = self._call_ollama_llm(headline, summary, symbol, company_name, macro_regime)
            except Exception as e:
                logger.warning(f"Ollama sentiment call failed: {e}. Falling back...")

        # Option 2: Groq Ultra-Fast API
        if result is None and CONFIG.groq_api_key:
            try:
                result = self._call_groq_llm(headline, summary, symbol, company_name, macro_regime)
            except Exception as e:
                logger.warning(f"Groq sentiment call failed: {e}. Falling back...")

        # Option 3: Google Gemini API
        if result is None and CONFIG.gemini_api_key:
            try:
                result = self._call_gemini_llm(headline, summary, symbol, company_name, macro_regime)
            except Exception as e:
                logger.warning(f"Gemini sentiment call failed: {e}. Falling back...")

        # Option 4: OpenAI API
        if result is None and CONFIG.openai_api_key:
            try:
                result = self._call_openai_llm(headline, summary, symbol, company_name, macro_regime)
            except Exception as e:
                logger.warning(f"OpenAI sentiment call failed: {e}. Falling back...")

        # Option 5: Built-in Quant NLP Engine
        if result is None:
            result = self._quant_rule_engine(headline, summary, symbol, company_name, macro_regime)

        # Enforce MTF Long-Only mode: Convert bearish SHORT actions to AVOID
        if result.get("trade_action") == "SHORT" and (not CONFIG.short_selling_enabled or CONFIG.trading_mode == "MTF_PRIMARY"):
            result["trade_action"] = "AVOID"

        return result

    def _build_institutional_knowledge(self, symbol: str) -> str:
        """Extract underlying research thesis and fundamental drivers for why analysts/brokerages gave targets/downgrades."""
        try:
            consensus = BROKERAGE_SCRAPER.get_symbol_consensus(symbol)
            if not consensus or not consensus.get("brokerage_calls"):
                return ""

            calls = consensus["brokerage_calls"]
            lines = ["INSTITUTIONAL RESEARCH REASONING & ANALYST CONSENSUS:"]
            for c in calls[:3]:
                firm = c.get("brokerage_firm", "Brokerage")
                rating = c.get("rating", "NEUTRAL")
                target = c.get("target_price", 0.0)
                thesis = c.get("key_thesis", "")
                action = c.get("action_type", "").replace("_", " ")
                lines.append(f"- {firm} ({action} -> {rating}, Target: ₹{target:,.0f}): \"{thesis}\"")
            return "\n".join(lines)
        except Exception:
            return ""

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

        # Dynamic Feedback Memory Retrieval & Institutional Research Knowledge
        feedback_context = FEEDBACK_ENGINE.retrieve_dynamic_feedback_context(symbol, headline)
        institutional_knowledge = self._build_institutional_knowledge(symbol)

        prompt = f"""You are an elite quantitative hedge fund analyst on Dalal Street.
Analyze the pre-market financial catalyst for Indian stock: {company_name} ({symbol}) in the context of the current global macro regime.
{macro_block}
COMPANY CATALYST:
Headline: "{headline}"
Summary: "{summary}"

{institutional_knowledge}

DYNAMIC DPO FEEDBACK & PAST DALAL STREET TRAP LESSONS:
{feedback_context}

CRITICAL EXECUTION RULES:
1. Only issue BUY or SHORT if there is a FRESH, SPECIFIC, STRUCTURAL corporate catalyst (e.g. quarterly earnings beat/miss, major new contract/order win, USFDA approval/form 483, SEBI penalty/investigation, M&A) OR high-impact domestic fiscal/regulatory/tax reform (e.g. LTCG/STT tax relief, Budget capex boost, RBI rate cut) benefiting the mapped stock or index ETF.
2. Statements by the Finance Minister, Government, or RBI showing willingness to review, revisit, ease, or hear views on LTCG (Capital Gains) or STT (Securities Transaction Tax) are STRONGLY BULLISH (+0.60 to +0.85, BUY) catalysts for capital market proxies (BSE, CDSL, MCX, AMCs, brokers) and broad benchmark ETFs (NIFTYBEES), because markets immediately price in anticipated tax relief and liquidity tailwinds. DO NOT classify them as neutral.
3. If the headline is merely describing past price movement (e.g. "shares fall 3%", "slips in trade", "trades flat", "check returns", "live market updates"), you MUST set trade_action to "AVOID" and sentiment_score to 0.0. DO NOT chase past price moves.
4. Factor in the fundamental reasoning from institutional research desks (why targets were upgraded/downgraded).
5. Output valid JSON only:
- sentiment_score: float between -1.0 (extremely bearish) and +1.0 (extremely bullish)
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental & macro rationale (1-2 sentences)
- trade_action: "BUY" if sentiment_score >= {buy_thresh} and confidence >= 65, "SHORT" if sentiment_score <= {short_thresh} and confidence >= 65, else "AVOID"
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

CRITICAL RULES:
1. Only issue BUY or SHORT for fresh structural catalysts (earnings, major order win, regulatory action, M&A).
2. If headline is retrospective price reporting (e.g., "shares slip", "stocks down", "check returns", "live updates"), set sentiment_score: 0.0 and trade_action: "AVOID".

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
        """Query Google Gemini API directly with dynamic feedback injection (Latest 2.0 Flash)."""
        candidate_models = [getattr(CONFIG, "gemini_model", None) or "gemini-2.0-flash", "gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro"]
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

CRITICAL RULES:
1. Only issue BUY or SHORT for fresh structural catalysts (earnings beat/miss, major contract win, SEBI/FDA action, M&A) OR high-impact domestic fiscal/regulatory/tax reform (LTCG/STT tax relief, Budget capex boost, RBI rate cut).
2. Statements by the Finance Minister, Government, or RBI showing willingness to review, revisit, ease, or hear views on LTCG or STT are STRONGLY BULLISH (+0.65 to +0.85, BUY) catalysts for capital market proxies (BSE, CDSL, MCX, brokers) and broad market ETFs (NIFTYBEES). DO NOT classify them as neutral.
3. If headline is retrospective price reporting (e.g., "shares slip", "stocks down", "check returns", "live updates"), set sentiment_score: 0.0 and trade_action: "AVOID".

Evaluate the expected intraday price impact on NSE market open.
Output valid JSON only with keys:
- sentiment_score: float between -1.0 (extremely bearish) and +1.0 (extremely bullish)
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental rationale (1-2 sentences)
- trade_action: "BUY" if sentiment_score >= 0.50 and confidence >= 65, "SHORT" if sentiment_score <= -0.50 and confidence >= 65, else "AVOID"
"""
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"response_mime_type": "application/json", "temperature": 0.1},
        }

        last_err = None
        for model_name in candidate_models:
            if not model_name:
                continue
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={CONFIG.gemini_api_key}"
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
                        "reasoning": parsed.get("reasoning", f"Gemini ({model_name}) catalyst assessment"),
                        "trade_action": action,
                    }
                else:
                    last_err = f"HTTP {res.status_code}: {res.text}"
            except Exception as e:
                last_err = str(e)

        raise RuntimeError(f"All Gemini models failed: {last_err}")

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

CRITICAL RULES:
1. Only issue BUY or SHORT for fresh structural catalysts (earnings beat/miss, major contract win, SEBI/FDA action, M&A) OR high-impact domestic fiscal/regulatory/tax reform (LTCG/STT tax relief, Budget capex boost, RBI rate cut).
2. Statements by the Finance Minister, Government, or RBI showing willingness to review, revisit, ease, or hear views on LTCG or STT are STRONGLY BULLISH (+0.65 to +0.85, BUY) catalysts for capital market proxies (BSE, CDSL, MCX, brokers) and broad market ETFs (NIFTYBEES). DO NOT classify them as neutral.
3. If headline is retrospective price reporting (e.g., "shares slip", "stocks down", "check returns", "live updates"), set sentiment_score: 0.0 and trade_action: "AVOID".

Evaluate the expected intraday price impact on NSE market open.
Output valid JSON only with keys:
- sentiment_score: float between -1.0 (extremely bearish) and +1.0 (extremely bullish)
- confidence_pct: float (0 to 100)
- reasoning: brief concise fundamental rationale (1-2 sentences)
- trade_action: "BUY" if sentiment_score >= 0.50 and confidence >= 65, "SHORT" if sentiment_score <= -0.50 and confidence >= 65, else "AVOID"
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

        # Guard: Check if headline is retrospective price commentary / market noise
        if self.scraper.is_retrospective_noise(headline):
            return {
                "sentiment_score": 0.0,
                "conviction": SentimentConviction.NEUTRAL.value,
                "confidence_pct": 50.0,
                "reasoning": f"Filtered retrospective price commentary / market noise for {company_name}. Trade avoided to prevent mean-reversion trap.",
                "trade_action": "AVOID",
            }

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

        # Ingest systemic domestic fiscal and tax reform policy catalysts
        macro_policy_catalysts = [
            ("hear views on ltcg", 0.80, "FM consultation on LTCG tax relief"),
            ("hear views on", 0.65, "Govt consultation on tax relief/rationalization"),
            ("review stt", 0.75, "Govt review on STT reduction"),
            ("ltcg", 0.55, "LTCG capital gains tax catalyst"),
            ("stt", 0.55, "Securities Transaction Tax catalyst"),
            ("budget preparations", 0.50, "Pre-budget policy catalyst"),
            ("union budget", 0.45, "Budget economic driver"),
            ("tax relief", 0.65, "Direct tax relief catalyst"),
            ("gst rationalization", 0.50, "GST margin relief"),
            ("repo rate cut", 0.70, "RBI monetary easing"),
        ]
        for phrase, weight, desc in macro_policy_catalysts:
            if phrase in text and not any(phrase in r for r in reasons):
                score += weight
                reasons.append(f"🏛️ Policy Catalyst: '{desc}' ({weight:+.2f})")

        # 2. Blend with Global Macro Beta Regime (70% Company Catalyst + 30% Macro Climate)
        macro_score = macro_regime.macro_score if macro_regime else 0.0
        if macro_regime:
            score = round(score * 0.70 + macro_score * 0.30, 3)
            reasons.append(f"Global Macro [{macro_regime.regime_label}]: {macro_score:+.2f}")

        # 3. Blend with Institutional Brokerage Consensus & Price Targets
        try:
            from trading_agents.scrapers.brokerage_scraper import BROKERAGE_SCRAPER
            consensus = BROKERAGE_SCRAPER.get_symbol_consensus(symbol)
            if consensus:
                if consensus["consensus_rating"] in ["STRONG_BUY", "BUY"] and consensus["consensus_upside_pct"] >= 15.0:
                    score = round(score + 0.12, 3)
                    reasons.append(f"🏛️ Institutional Brokerage Consensus: {consensus['consensus_rating']} (Avg Upside: +{consensus['consensus_upside_pct']}%, Target: ₹{consensus['consensus_target_price']:,.0f})")
                elif consensus["consensus_rating"] == "SELL" or consensus["consensus_upside_pct"] < 0:
                    score = round(score - 0.20, 3)
                    reasons.append(f"⚠️ Institutional Brokerage Warning: {consensus['consensus_rating']} ({consensus['consensus_upside_pct']}%)")
        except Exception:
            pass

        # 4. Apply Symbol-Level Empirical Feedback Penalty if available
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
            buy_thresh, short_thresh = 0.70, -0.35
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

    def _ingest_v_shape_pattern_catalysts(
        self,
        db: Any,
        recent_headlines: set[str],
    ) -> list[NewsEvent]:
        """
        Natively attach real-time Technical V-Shape Reversal Pattern detection inside Agent 1.
        Scans live market charts for Next-Day Swing & Same-Day Intraday V-Shape breakouts,
        and directly emits them as high-conviction catalyst NewsEvent records for Agent 2.
        """
        import yfinance as yf
        from datetime import datetime
        from trading_agents.scrapers.ticker_mapper import INDIAN_STOCK_DIRECTORY

        logger.info("📐 [Agent 1 Attached Pattern Radar] Scanning live exchange charts for Same-Day & Next-Day V-Shape reversals...")
        pattern_events: list[NewsEvent] = []

        bad_tickers = {"LTIM.NS", "TATAMOTORS.NS", "MUTHOOTFIN.NS"}
        symbols = [v["symbol"] for v in INDIAN_STOCK_DIRECTORY.values() if v["symbol"] not in bad_tickers][:35]

        # 1. Next-Day Swing Apex Bottom Reversals (Daily candles)
        candidate_events: list[tuple[float, NewsEvent]] = []
        try:
            df_daily_all = yf.download(symbols, period="10d", interval="1d", progress=False, group_by="ticker", auto_adjust=False)
        except Exception:
            df_daily_all = None

        for sym in symbols:
            try:
                if df_daily_all is not None and sym in df_daily_all:
                    df = df_daily_all[sym].dropna()
                else:
                    df = yf.download(sym, period="10d", interval="1d", progress=False, auto_adjust=False).dropna()

                if len(df) < 5:
                    continue

                c = df["Close"]
                h = df["High"]
                l = df["Low"]
                v = df["Volume"]

                curr_p = float(c.iloc[-1])
                recent_lows = l.iloc[-4:-1]
                if recent_lows.empty:
                    continue
                apex_idx = recent_lows.idxmin()
                apex_p = float(recent_lows.min())

                pre_apex_highs = h.loc[:apex_idx].iloc[-4:]
                if len(pre_apex_highs) < 1:
                    continue
                peak_p = float(pre_apex_highs.max())

                drop_pct = ((peak_p - apex_p) / peak_p) * 100.0
                # Swing drop >= 2.5%, buying bottom recovery between 20% and 60%
                if drop_pct >= 2.50 and (peak_p - apex_p) > 0:
                    retrace_pct = ((curr_p - apex_p) / (peak_p - apex_p)) * 100.0
                    days_from_apex = (df.index[-1] - apex_idx).days

                    if 20.0 <= retrace_pct <= 60.0 and days_from_apex <= 4:
                        vol_recent = float(v.iloc[-1])
                        vol_avg = float(v.iloc[-5:-1].mean()) if len(v) >= 5 else vol_recent
                        vol_ratio = round(vol_recent / max(1.0, vol_avg), 2)
                        if vol_ratio < 1.15:
                            continue

                        risk = curr_p - (apex_p * 0.994)
                        reward = peak_p - curr_p
                        rr_ratio = round(reward / max(0.01, risk), 2)
                        if rr_ratio < 1.8:
                            continue

                        quality_score = round(
                            min(99.0, 75.0 + min(12.0, (drop_pct - 2.5) * 4.0) + min(8.0, (vol_ratio - 1.0) * 6.0) + min(5.0, (rr_ratio - 1.8) * 2.0)),
                            1
                        )
                        target_p = round(peak_p, 2)
                        headline = f"Confirmed Next-Day Apex Bottom Reversal for {sym} (Entry ₹{curr_p:.2f} near Low ₹{apex_p:.2f} -> Target High ₹{target_p:.2f}, R:R {rr_ratio}:1)"
                        if headline in recent_headlines:
                            continue

                        company_name = sym.replace(".NS", "")
                        ev = NewsEvent(
                            source="Agent 1: Technical Pattern Radar (Next-Day Apex Reversal)",
                            headline=headline,
                            summary=(
                                f"Autonomous Technical Pattern Ingestion: Next-Day Apex Bottom Reversal confirmed on {sym}. "
                                f"Stock fell {drop_pct:.1f}% from Peak ₹{peak_p:.2f} to Apex Low ₹{apex_p:.2f} ({apex_idx.strftime('%d-%b')}). "
                                f"Buying early bounce at ₹{curr_p:.2f} with Target set to Peak High ₹{target_p:.2f} and tight SL below ₹{apex_p * 0.994:.2f}."
                            ),
                            url="",
                            published_at=datetime.utcnow(),
                            symbol=sym,
                            company_name=company_name,
                            sector="Equities",
                            sentiment_score=0.96,
                            conviction=SentimentConviction.HIGH_POSITIVE.value,
                            confidence_pct=quality_score,
                            reasoning=f"High-conviction Next-Day Apex Bottom Reversal: Buying near low with Target = Peak High (R:R {rr_ratio}:1).",
                            trade_action="BUY",
                            processed_for_order=False,
                            created_at=datetime.utcnow(),
                        )
                        candidate_events.append((quality_score, ev))
            except Exception as e:
                logger.debug(f"Pattern radar error for {sym}: {e}")

        # 2. Same-Day Intraday Apex Bottom Reversals (5-minute candles)
        from datetime import timedelta
        now_ist = datetime.utcnow() + timedelta(hours=5, minutes=30)
        ist_minutes = now_ist.hour * 60 + now_ist.minute
        if (9 * 60 + 30) <= ist_minutes <= (15 * 60):
            for sym in symbols[:20]:
                try:
                    df_5m = yf.download(sym, period="1d", interval="5m", progress=False, auto_adjust=False)
                    if df_5m.empty or len(df_5m) < 12:
                        continue
                    h_5m = df_5m["High"]
                    l_5m = df_5m["Low"]
                    c_5m = df_5m["Close"]
                    v_5m = df_5m["Volume"]

                    eval_bars = min(8, len(df_5m) // 2)
                    morning_high = float(h_5m.iloc[:eval_bars].max())
                    morning_high_idx = h_5m.iloc[:eval_bars].idxmax()

                    after_high_lows = l_5m.loc[morning_high_idx:]
                    if len(after_high_lows) < 4:
                        continue
                    apex_low = float(after_high_lows.min())
                    apex_idx = after_high_lows.idxmin()

                    curr_p = float(c_5m.iloc[-1])
                    drop_pct = ((morning_high - apex_low) / morning_high) * 100.0

                    # Intraday Apex Reversal: Drop >= 1.40%, buying bottom recovery between 15% and 55%
                    if drop_pct >= 1.40 and (morning_high - apex_low) > 0:
                        retrace_pct = ((curr_p - apex_low) / (morning_high - apex_low)) * 100.0
                        if 15.0 <= retrace_pct <= 55.0 and curr_p > apex_low * 1.002:
                            vol_recent = float(v_5m.iloc[-2:].mean())
                            vol_avg = float(v_5m.iloc[:-2].mean()) if len(v_5m) > 4 else vol_recent
                            vol_ratio = round(vol_recent / max(1.0, vol_avg), 2)
                            if vol_ratio < 1.15:
                                continue

                            risk = curr_p - (apex_low * 0.996)
                            reward = morning_high - curr_p
                            rr_ratio = round(reward / max(0.01, risk), 2)
                            if rr_ratio < 1.8:
                                continue

                            quality_score = round(
                                min(99.0, 75.0 + min(12.0, (drop_pct - 1.4) * 5.0) + min(8.0, (vol_ratio - 1.0) * 8.0) + min(5.0, (rr_ratio - 1.8) * 2.0)),
                                1
                            )
                            target_p = round(morning_high, 2)
                            headline = f"Confirmed Same-Day Apex Bottom Reversal for {sym} (Entry ₹{curr_p:.2f} near Low ₹{apex_low:.2f} -> Target High ₹{target_p:.2f}, R:R {rr_ratio}:1)"
                            if headline in recent_headlines:
                                continue

                            company_name = sym.replace(".NS", "")
                            ev = NewsEvent(
                                source="Agent 1: Technical Pattern Radar (Same-Day Apex Reversal)",
                                headline=headline,
                                summary=(
                                    f"Autonomous Technical Pattern Ingestion: Same-Day Apex Bottom Reversal confirmed on {sym}. "
                                    f"Stock dropped {drop_pct:.1f}% from Morning High ₹{morning_high:.2f} to Apex Low ₹{apex_low:.2f}. "
                                    f"Buying bottom bounce at ₹{curr_p:.2f} with Target set to Morning High ₹{target_p:.2f} and tight SL below ₹{apex_low * 0.996:.2f}."
                                ),
                                url="",
                                published_at=datetime.utcnow(),
                                symbol=sym,
                                company_name=company_name,
                                sector="Equities",
                                sentiment_score=0.92,
                                conviction=SentimentConviction.HIGH_POSITIVE.value,
                                confidence_pct=quality_score,
                                reasoning=f"High-conviction Same-Day Apex Bottom Reversal: Buying near low with Target = Session High (R:R {rr_ratio}:1).",
                                trade_action="BUY",
                                processed_for_order=False,
                                created_at=datetime.utcnow(),
                            )
                            candidate_events.append((quality_score, ev))
                except Exception as e:
                    logger.debug(f"Same-day pattern radar error for {sym}: {e}")

        # Strictly emit ONLY the single highest quality setup (Top 1) to eliminate noisy duplicates
        candidate_events.sort(key=lambda x: x[0], reverse=True)
        if candidate_events and candidate_events[0][0] >= 85.0:
            top_ev = candidate_events[0][1]
            recent_headlines.add(top_ev.headline)
            db.add(top_ev)
            pattern_events.append(top_ev)
            logger.info(f"⚡ [Agent 1 Attached Pattern] Emitted Sole Top-Conviction V-Shape catalyst: {top_ev.headline}")

        return pattern_events

"""Financial LLM Chat Service supporting Groq, Gemini, OpenAI, Ollama, and Local Quant AI."""

import json
import logging
import os
import re
import time
from typing import Any, Optional
import requests
import yfinance as yf

from trading_agents.config import CONFIG
from trading_agents.scrapers.ticker_mapper import INDIAN_STOCK_DIRECTORY

logger = logging.getLogger("backend.llm_chat")


def get_available_models() -> dict[str, Any]:
    """Return available LLM providers and configured status."""
    providers = []

    # 1. Groq
    if CONFIG.groq_api_key:
        providers.append({
            "id": "groq",
            "name": "Groq Llama 3.3 (Ultra-Fast)",
            "model": CONFIG.groq_model or "llama-3.3-70b-versatile",
            "status": "active",
            "speed": "⚡ < 500ms",
            "is_default": True,
        })
    else:
        providers.append({
            "id": "groq",
            "name": "Groq Llama 3.3",
            "model": "llama-3.3-70b-versatile",
            "status": "requires_key",
            "speed": "⚡ Fast",
            "is_default": False,
        })

    # 2. Google Gemini (Latest 2.0 Flash)
    gem_model = getattr(CONFIG, "gemini_model", None) or "gemini-2.0-flash"
    if CONFIG.gemini_api_key:
        providers.append({
            "id": "gemini",
            "name": f"Google Gemini 2.0 Flash (Latest)",
            "model": gem_model,
            "status": "active",
            "speed": "⚡ < 400ms",
            "is_default": not bool(CONFIG.groq_api_key),
        })
    else:
        providers.append({
            "id": "gemini",
            "name": "Google Gemini 2.0 Flash",
            "model": gem_model,
            "status": "requires_key",
            "speed": "⚡ Fast",
            "is_default": False,
        })

    # 3. OpenAI
    if CONFIG.openai_api_key:
        providers.append({
            "id": "openai",
            "name": "OpenAI GPT-4o Mini",
            "model": CONFIG.llm_model or "gpt-4o-mini",
            "status": "active",
            "speed": "✨ High Reasoning",
            "is_default": False,
        })
    else:
        providers.append({
            "id": "openai",
            "name": "OpenAI GPT-4o",
            "model": "gpt-4o-mini",
            "status": "requires_key",
            "speed": "✨ High Reasoning",
            "is_default": False,
        })

    # 4. Local Ollama
    ollama_active = False
    if CONFIG.ollama_model:
        try:
            r = requests.get(f"{CONFIG.ollama_base_url}/api/tags", timeout=2)
            if r.status_code == 200:
                ollama_active = True
        except Exception:
            pass

    providers.append({
        "id": "ollama",
        "name": f"Local Ollama ({CONFIG.ollama_model or 'offline'})",
        "model": CONFIG.ollama_model or "llama3",
        "status": "active" if ollama_active else "offline",
        "speed": "💻 On-Device",
        "is_default": False,
    })

    # 5. Dalal Street Quant Rule Engine
    providers.append({
        "id": "quant",
        "name": "Dalal Street Quant Engine",
        "model": "quant-rules-v2",
        "status": "active",
        "speed": "⚡ Real-Time",
        "is_default": not any(p["status"] == "active" for p in providers[:3]),
    })

    return {
        "providers": providers,
        "active_provider_count": sum(1 for p in providers if p["status"] == "active"),
    }


def fetch_stock_context(symbol: str) -> Optional[dict[str, Any]]:
    """Fetch live market snapshot for Indian equities to inject into LLM context."""
    clean_sym = symbol.strip().upper()
    if not clean_sym.endswith(".NS") and not clean_sym.endswith(".BO") and not clean_sym.startswith("^"):
        clean_sym = f"{clean_sym}.NS"

    try:
        ticker = yf.Ticker(clean_sym)
        fi = getattr(ticker, "fast_info", None)
        price = float(getattr(fi, "last_price", 0.0) or 0.0)
        prev_close = float(getattr(fi, "previous_close", price) or price)
        day_high = float(getattr(fi, "day_high", price) or price)
        day_low = float(getattr(fi, "day_low", price) or price)
        year_high = float(getattr(fi, "year_high", price) or price)
        year_low = float(getattr(fi, "year_low", price) or price)
        mcap = float(getattr(fi, "market_cap", 0.0) or 0.0)

        change_pct = ((price - prev_close) / prev_close * 100.0) if prev_close > 0 else 0.0

        company_name = INDIAN_STOCK_DIRECTORY.get(clean_sym.replace(".NS", ""), {}).get("name", clean_sym)
        sector = INDIAN_STOCK_DIRECTORY.get(clean_sym.replace(".NS", ""), {}).get("sector", "Equities")

        # Fetch recent 2 news headlines
        recent_news = []
        try:
            news_items = getattr(ticker, "news", []) or []
            for item in news_items[:3]:
                content = item.get("content", {})
                title = content.get("title") or item.get("title") or item.get("headline")
                if title:
                    recent_news.append(title.strip())
        except Exception:
            pass

        return {
            "symbol": clean_sym,
            "company_name": company_name,
            "sector": sector,
            "current_price": round(price, 2),
            "change_pct": round(change_pct, 2),
            "day_range": f"₹{day_low:.2f} - ₹{day_high:.2f}",
            "year_range": f"₹{year_low:.2f} - ₹{year_high:.2f}",
            "market_cap_cr": round(mcap / 1e7, 2) if mcap > 0 else None,
            "recent_news": recent_news,
        }
    except Exception as e:
        logger.debug(f"Could not fetch stock context for {symbol}: {e}")
        return None


def chat_with_llm(
    messages: list[dict[str, str]],
    provider: str = "auto",
    symbol: Optional[str] = None,
    temperature: float = 0.3,
) -> dict[str, Any]:
    """
    Process conversation with financial LLM and return rich markdown response.
    """
    start_time = time.time()
    
    # 1. Detect if a stock ticker is mentioned or passed
    stock_ctx = None
    if symbol:
        stock_ctx = fetch_stock_context(symbol)
    else:
        # Check last user message for known Indian stock symbols
        last_user_msg = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
        for sym_key in INDIAN_STOCK_DIRECTORY.keys():
            if re.search(r'\b' + re.escape(sym_key) + r'\b', last_user_msg, re.IGNORECASE):
                stock_ctx = fetch_stock_context(INDIAN_STOCK_DIRECTORY[sym_key]["symbol"])
                break

    # Build system prompt with real-time financial market intelligence
    stock_block = ""
    if stock_ctx:
        news_str = "\n".join(f"- {n}" for n in stock_ctx.get("recent_news", [])) if stock_ctx.get("recent_news") else "No breaking headlines."
        stock_block = f"""
LIVE REAL-TIME MARKET CONTEXT ({stock_ctx['symbol']} - {stock_ctx['company_name']}):
- Sector: {stock_ctx['sector']}
- Live Price: ₹{stock_ctx['current_price']:.2f} ({stock_ctx['change_pct']:+.2f}%)
- Today's Range: {stock_ctx['day_range']}
- 52-Week Range: {stock_ctx['year_range']}
- Market Cap: ₹{stock_ctx['market_cap_cr']} Cr
- Recent Corporate Catalysts:
{news_str}
"""

    system_prompt = f"""You are the Dalal Street Quantitative AI Copilot — an elite institutional financial analyst and quantitative portfolio strategist for Indian Equities (NSE/BSE), F&O derivatives, and macroeconomic regimes.

KEY CAPABILITIES:
1. Provide deep quantitative analysis, technical levels (Support, Resistance, 20-EMA, 200-EMA, RSI), and institutional fair valuation (DCF, EV/EBITDA, P/E multiples).
2. Explain the Autonomous Trading Multi-Agent framework:
   - Agent 1: Real-Time News Catalyst Ingestion & NLP Sentiment Scoring.
   - Agent 2: Risk Sizing (max 5% capital), 2:1 R:R (1.8% SL / 3.6% TP), Nifty 50 Trend Alignment.
   - Agent 3: Real-Time Tick Monitor with Breakeven Shields, Early Loss Choking, and 50% TP1 Scale-Outs.
   - Agent 4: Post-market P&L analysis, tradebook logging, and Bayesian feedback calibration.
3. Structure your answers with clear markdown headings, bullet points, clean formatting, and bold key metrics.
4. When giving trading perspectives, always emphasize sound risk management (Stop-Loss, Position Sizing, Risk-to-Reward ratio).

{stock_block}
"""

    # Resolve provider
    chosen_provider = provider.lower()
    if chosen_provider == "auto":
        if CONFIG.groq_api_key:
            chosen_provider = "groq"
        elif CONFIG.gemini_api_key:
            chosen_provider = "gemini"
        elif CONFIG.openai_api_key:
            chosen_provider = "openai"
        elif CONFIG.ollama_model:
            chosen_provider = "ollama"
        else:
            chosen_provider = "quant"

    response_text = ""
    model_used = "Quant Rules v2"

    try:
        if chosen_provider == "groq" and CONFIG.groq_api_key:
            response_text, model_used = _call_groq_chat(messages, system_prompt, temperature)
        elif chosen_provider == "gemini" and CONFIG.gemini_api_key:
            response_text, model_used = _call_gemini_chat(messages, system_prompt, temperature)
        elif chosen_provider == "openai" and CONFIG.openai_api_key:
            response_text, model_used = _call_openai_chat(messages, system_prompt, temperature)
        elif chosen_provider == "ollama" and CONFIG.ollama_model:
            response_text, model_used = _call_ollama_chat(messages, system_prompt, temperature)
        else:
            response_text, model_used = _quant_rule_chat(messages, stock_ctx)
    except Exception as exc:
        logger.warning(f"Primary provider {chosen_provider} failed: {exc}. Trying fallback...")
        # Graceful fallback chain
        try:
            if CONFIG.gemini_api_key and chosen_provider != "gemini":
                response_text, model_used = _call_gemini_chat(messages, system_prompt, temperature)
            elif CONFIG.groq_api_key and chosen_provider != "groq":
                response_text, model_used = _call_groq_chat(messages, system_prompt, temperature)
            else:
                response_text, model_used = _quant_rule_chat(messages, stock_ctx)
        except Exception:
            response_text, model_used = _quant_rule_chat(messages, stock_ctx)

    elapsed_ms = int((time.time() - start_time) * 1000)

    # Generate contextual follow-up suggestions
    suggestions = _generate_followup_suggestions(messages, stock_ctx)

    return {
        "message": {
            "role": "assistant",
            "content": response_text,
        },
        "model": model_used,
        "provider": chosen_provider,
        "latency_ms": elapsed_ms,
        "stock_context": stock_ctx,
        "suggested_followups": suggestions,
    }


def _call_groq_chat(messages: list[dict[str, str]], system_prompt: str, temperature: float) -> tuple[str, str]:
    from groq import Groq
    client = Groq(api_key=CONFIG.groq_api_key.strip(), max_retries=1)
    model = CONFIG.groq_model or "llama-3.3-70b-versatile"
    
    formatted_messages = [{"role": "system", "content": system_prompt}]
    for m in messages[-10:]:
        formatted_messages.append({"role": m["role"], "content": m["content"]})

    completion = client.chat.completions.create(
        model=model,
        messages=formatted_messages,
        temperature=temperature,
        max_tokens=2048,
    )
    raw = completion.choices[0].message.content or ""
    if "</think>" in raw:
        raw = raw.split("</think>")[-1].strip()
    return raw, f"Groq ({model})"


def _call_gemini_chat(messages: list[dict[str, str]], system_prompt: str, temperature: float) -> tuple[str, str]:
    candidate_models = [getattr(CONFIG, "gemini_model", None) or "gemini-2.0-flash", "gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro"]
    headers = {"Content-Type": "application/json"}

    contents = []
    first_user = True
    for m in messages[-10:]:
        role = "user" if m["role"] == "user" else "model"
        text = m["content"]
        if first_user and role == "user":
            text = f"[SYSTEM INSTRUCTION: {system_prompt}]\n\nUser Question: {text}"
            first_user = False
        contents.append({"role": role, "parts": [{"text": text}]})

    payload = {
        "contents": contents,
        "generationConfig": {"temperature": temperature, "maxOutputTokens": 2048},
    }

    last_err = None
    for model_name in candidate_models:
        if not model_name:
            continue
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={CONFIG.gemini_api_key}"
            res = requests.post(url, headers=headers, json=payload, timeout=20)
            if res.status_code == 200:
                data = res.json()
                parts = data["candidates"][0]["content"]["parts"]
                return "".join(p.get("text", "") for p in parts), f"Google Gemini ({model_name})"
            else:
                last_err = f"HTTP {res.status_code}: {res.text}"
        except Exception as e:
            last_err = str(e)

    raise RuntimeError(f"All Gemini models failed: {last_err}")


def _call_openai_chat(messages: list[dict[str, str]], system_prompt: str, temperature: float) -> tuple[str, str]:
    url = "https://api.openai.com/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {CONFIG.openai_api_key}",
        "Content-Type": "application/json",
    }
    model = CONFIG.llm_model or "gpt-4o-mini"
    formatted_messages = [{"role": "system", "content": system_prompt}]
    for m in messages[-10:]:
        formatted_messages.append({"role": m["role"], "content": m["content"]})

    res = requests.post(
        url,
        headers=headers,
        json={"model": model, "messages": formatted_messages, "temperature": temperature, "max_tokens": 2048},
        timeout=20,
    )
    if res.status_code == 200:
        content = res.json()["choices"][0]["message"]["content"]
        return content, f"OpenAI ({model})"
    raise RuntimeError(f"OpenAI API error {res.status_code}: {res.text}")


def _call_ollama_chat(messages: list[dict[str, str]], system_prompt: str, temperature: float) -> tuple[str, str]:
    url = f"{CONFIG.ollama_base_url}/api/chat"
    model = CONFIG.ollama_model or "llama3"
    formatted_messages = [{"role": "system", "content": system_prompt}]
    for m in messages[-10:]:
        formatted_messages.append({"role": m["role"], "content": m["content"]})

    res = requests.post(
        url,
        json={"model": model, "messages": formatted_messages, "stream": False, "options": {"temperature": temperature}},
        timeout=30,
    )
    if res.status_code == 200:
        content = res.json().get("message", {}).get("content", "")
        return content, f"Ollama ({model})"
    raise RuntimeError(f"Ollama error {res.status_code}: {res.text}")


def _quant_rule_chat(messages: list[dict[str, str]], stock_ctx: Optional[dict[str, Any]]) -> tuple[str, str]:
    last_query = messages[-1]["content"].lower() if messages else ""

    if stock_ctx:
        sym = stock_ctx["symbol"]
        price = stock_ctx["current_price"]
        chg = stock_ctx["change_pct"]
        resp = f"""### 📊 Real-Time Institutional Analysis: **{stock_ctx['company_name']} ({sym})**

- **Live Market Price:** `₹{price:.2f}` ({chg:+.2f}%)
- **Sector:** {stock_ctx['sector']}
- **Day's Range:** `{stock_ctx['day_range']}`
- **52-Week Range:** `{stock_ctx['year_range']}`
- **Market Capitalization:** `₹{stock_ctx.get('market_cap_cr', 'N/A')} Cr`

---

#### 🎯 Strategic Quant Assessment
1. **Trend & Momentum Structure:** The stock is currently trading at `₹{price:.2f}`. Support benchmark lies near `{stock_ctx['day_range'].split('-')[0].strip()}`, with immediate overhead supply near `{stock_ctx['day_range'].split('-')[-1].strip()}`.
2. **Autonomous Multi-Agent Posture:** 
   - **Agent 1 (Sentiment):** Monitoring breaking regulatory, quarterly results and order wins.
   - **Agent 2 (Execution Guard):** Enforcing max 5% sizing and Nifty 50 trend alignment.
   - **Agent 3 (Position Monitor):** Active Breakeven Shield (+0.75%), Early Loss Choke (-0.75%), and 50% TP1 scale-out (+1.30%).

> **Key Takeaway:** Monitor broader Nifty 50 beta alignment before deploying fresh capital. Maintain strict 2:1 Risk-to-Reward ratio.
"""
        return resp, "Dalal Street Quant Rule Engine"

    resp = """### 🤖 Dalal Street Institutional Copilot

I can assist you with comprehensive financial analysis across Indian equities:

1. **Live Stock Valuations & Technicals:** Type any Indian stock name (e.g. *Reliance*, *HDFC Bank*, *TCS*, *Tata Motors*) to get real-time price, valuation multiples, and support/resistance levels.
2. **Autonomous Trading Agents:** Ask about Agent 1 (News NLP), Agent 2 (Order Execution & Nifty Guard), Agent 3 (Breakeven Shields & Loss Choking), or Agent 4 (Post-Market Review).
3. **Macro Regimes & Sector Breadth:** Analyze crude oil shocks, US 10Y yields, and Indian market sentiment regimes.

*Try asking:*  
- *"What is the valuation outlook for HDFC Bank vs ICICI Bank?"*  
- *"Explain how Agent 3 uses the Breakeven Shield to protect gains."*  
- *"Give me a multi-scenario price target for Reliance Industries."*
"""
    return resp, "Dalal Street Quant Rule Engine"


def _generate_followup_suggestions(messages: list[dict[str, str]], stock_ctx: Optional[dict[str, Any]]) -> list[str]:
    if stock_ctx:
        sym = stock_ctx["company_name"]
        return [
            f"What are key support and resistance levels for {sym}?",
            f"How does {sym} compare to sector peers?",
            f"What are the major downside risks for {sym}?",
            "What is the current Nifty 50 trend alignment?",
        ]
    return [
        "Analyze Reliance Industries Q2 financial outlook",
        "Explain how the Autonomous Multi-Agent Trading System works",
        "What are the top Nifty 100 upside targets today?",
        "How does the Breakeven Shield protect trading profits?",
    ]

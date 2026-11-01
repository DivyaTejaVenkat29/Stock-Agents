"""Jio SIM Android SMS Gateway Service.
Turns your Jio SIM-enabled Android phone into an automated SMS alert dispatcher.
Supports sending alerts to MULTIPLE phone numbers simultaneously.
Enforces Jio's 100 SMS/day limit with daily persistent tracking and customizable Grade A+ alerts.
"""

from __future__ import annotations

import json
import logging
import re
from datetime import date, datetime
from pathlib import Path
from typing import Any, List, Optional

import requests

logger = logging.getLogger(__name__)

CONFIG_FILE = Path(__file__).resolve().parent.parent / "jio_sms_config.json"
TRACKER_FILE = Path(__file__).resolve().parent.parent / "jio_sms_daily_tracker.json"

DEFAULT_CONFIG = {
    "enabled": False,
    "gateway_url": "http://192.168.1.100:8080/message",  # Local IP of Android phone running SMS Gateway
    "api_token": "",  # Optional API token if configured in app
    "recipient_phones": [],  # List of numbers e.g. ["+919876543210", "+919123456789"]
    "recipient_phone": "",   # Legacy string fallback
    "daily_quota": 95,       # Safe cap (below Jio's 100 free SMS/day limit to prevent carrier charges)
    "min_grade": "A+",       # Only dispatch SMS for high-probability setups: A+, A, or ALL
    "cooldown_minutes_per_symbol": 30,  # Prevent spamming alerts for the same symbol
}


def parse_phone_numbers(raw_input: Any) -> list[str]:
    """Parse comma, semicolon, space or newline separated phone numbers into a clean list."""
    if isinstance(raw_input, list):
        items = raw_input
    elif isinstance(raw_input, str):
        items = re.split(r"[\r\n,;]+", raw_input)
    else:
        return []

    cleaned: list[str] = []
    seen = set()
    for item in items:
        # Strip spaces and non-standard chars
        num = str(item).strip()
        if not num:
            continue
        # Ensure proper +91 formatting if 10-digit Indian number given
        digits_only = re.sub(r"[^\d]", "", num)
        if len(digits_only) == 10 and not num.startswith("+"):
            formatted = f"+91{digits_only}"
        elif len(digits_only) == 12 and digits_only.startswith("91") and not num.startswith("+"):
            formatted = f"+{digits_only}"
        else:
            formatted = num

        if formatted not in seen:
            seen.add(formatted)
            cleaned.append(formatted)

    return cleaned


def load_config() -> dict[str, Any]:
    """Load Jio SMS gateway settings."""
    if not CONFIG_FILE.exists():
        save_config(DEFAULT_CONFIG)
        return dict(DEFAULT_CONFIG)
    try:
        with open(CONFIG_FILE, "r", encoding="utf-8") as f:
            cfg = json.load(f)
            merged = {**DEFAULT_CONFIG, **cfg}
            # Migrate legacy recipient_phone to recipient_phones list if present
            if not merged.get("recipient_phones") and merged.get("recipient_phone"):
                merged["recipient_phones"] = parse_phone_numbers(merged["recipient_phone"])
            return merged
    except Exception as exc:
        logger.error(f"Error loading Jio SMS config: {exc}")
        return dict(DEFAULT_CONFIG)


def save_config(cfg: dict[str, Any]) -> dict[str, Any]:
    """Save updated Jio SMS gateway settings."""
    try:
        # Ensure clean phone list
        if "recipient_phones" in cfg:
            cfg["recipient_phones"] = parse_phone_numbers(cfg["recipient_phones"])
            cfg["recipient_phone"] = ", ".join(cfg["recipient_phones"])
        elif "recipient_phone" in cfg:
            cfg["recipient_phones"] = parse_phone_numbers(cfg["recipient_phone"])
            cfg["recipient_phone"] = ", ".join(cfg["recipient_phones"])

        with open(CONFIG_FILE, "w", encoding="utf-8") as f:
            json.dump(cfg, f, indent=2)
        return cfg
    except Exception as exc:
        logger.error(f"Error saving Jio SMS config: {exc}")
        return cfg


def _load_tracker() -> dict[str, Any]:
    """Load daily quota usage."""
    today_str = date.today().isoformat()
    default_tracker = {"date": today_str, "sent_count": 0, "history": []}
    if not TRACKER_FILE.exists():
        return default_tracker
    try:
        with open(TRACKER_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            if data.get("date") != today_str:
                return default_tracker
            return data
    except Exception:
        return default_tracker


def _save_tracker(tracker: dict[str, Any]) -> None:
    """Save daily quota usage."""
    try:
        with open(TRACKER_FILE, "w", encoding="utf-8") as f:
            json.dump(tracker, f, indent=2)
    except Exception as exc:
        logger.error(f"Error saving Jio SMS tracker: {exc}")


def get_sms_status() -> dict[str, Any]:
    """Retrieve current Jio SMS gateway configuration and quota status."""
    cfg = load_config()
    tracker = _load_tracker()
    daily_quota = cfg.get("daily_quota", 95)
    sent_count = tracker.get("sent_count", 0)
    remaining = max(0, daily_quota - sent_count)
    phone_list = cfg.get("recipient_phones", [])

    return {
        "enabled": cfg.get("enabled", False),
        "gateway_url": cfg.get("gateway_url"),
        "recipient_phones": phone_list,
        "recipient_phone": ", ".join(phone_list),
        "phone_count": len(phone_list),
        "min_grade": cfg.get("min_grade", "A+"),
        "daily_quota": daily_quota,
        "sent_today": sent_count,
        "remaining_today": remaining,
        "has_token": bool(cfg.get("api_token")),
        "last_alerts": tracker.get("history", [])[-8:],
    }


def send_raw_sms(recipients: list[str] | str, message: str) -> tuple[bool, str, int]:
    """Send SMS via Android HTTP Gateway endpoint to one or multiple numbers.
    Returns: (overall_success, status_message, successful_sends_count)
    """
    cfg = load_config()
    gateway_url = cfg.get("gateway_url", "").strip()
    api_token = cfg.get("api_token", "").strip()

    phone_list = parse_phone_numbers(recipients)
    if not phone_list:
        return False, "No recipient phone numbers provided", 0

    if not gateway_url:
        return False, "Gateway URL not configured", 0

    # Ensure URL has proper scheme and path
    clean_url = gateway_url
    if not clean_url.startswith("http://") and not clean_url.startswith("https://"):
        clean_url = f"http://{clean_url}"

    headers = {"Content-Type": "application/json"}
    if api_token:
        headers["Authorization"] = f"Bearer {api_token}"

    successful_sends = 0
    errors: list[str] = []

    # First attempt: Try bulk dispatch if gateway supports multiple numbers in one request
    try:
        bulk_payload = {
            "phoneNumbers": phone_list,
            "message": message,
        }
        resp = requests.post(clean_url, json=bulk_payload, headers=headers, timeout=5)
        if resp.status_code in (200, 201, 202):
            return True, f"Sent SMS to {len(phone_list)} number(s)", len(phone_list)
    except Exception:
        # Fallback to per-number dispatch below
        pass

    # Per-number dispatch for maximum compatibility across various SMS gateway apps
    for phone in phone_list:
        try:
            # Format 1: standard android-sms-gateway
            payload = {"phoneNumbers": [phone], "message": message}
            resp = requests.post(clean_url, json=payload, headers=headers, timeout=4)
            if resp.status_code in (200, 201, 202):
                successful_sends += 1
                continue

            # Format 2: simple SMS gateway format (to / text / message)
            fallback = {"to": phone, "message": message, "text": message}
            resp2 = requests.post(clean_url, json=fallback, headers=headers, timeout=4)
            if resp2.status_code in (200, 201, 202):
                successful_sends += 1
                continue

            errors.append(f"{phone}: HTTP {resp.status_code}")
        except requests.exceptions.ConnectionError:
            errors.append(f"Connection failed to {clean_url}. Is phone on Wi-Fi/Hotspot?")
            break
        except Exception as exc:
            errors.append(f"{phone}: {str(exc)[:50]}")

    if successful_sends > 0:
        return True, f"Delivered to {successful_sends}/{len(phone_list)} number(s)", successful_sends
    
    error_summary = "; ".join(errors[:3]) if errors else "Failed to send SMS"
    return False, error_summary, 0


def dispatch_stock_alert_sms(
    symbol: str,
    pattern_name: str,
    action: str,  # BUY or SELL
    price: float,
    target: float,
    sl: float,
    grade: str = "A+",
    vol_ratio: float = 1.0,
) -> tuple[bool, str]:
    """Dispatch stock pattern alert via Jio SIM to all configured phone numbers."""
    cfg = load_config()
    if not cfg.get("enabled", False):
        return False, "Jio SMS Alert service is currently disabled in settings"

    phone_list = cfg.get("recipient_phones", [])
    if not phone_list:
        return False, "No recipient phone numbers configured in Jio SMS settings"

    # Grade filter check
    min_grade = cfg.get("min_grade", "A+")
    grade_ranks = {"A+": 3, "A": 2, "B": 1, "ALL": 0}
    if grade_ranks.get(grade, 1) < grade_ranks.get(min_grade, 3):
        return False, f"Alert grade ({grade}) does not meet min_grade threshold ({min_grade})"

    # Quota check
    tracker = _load_tracker()
    daily_quota = cfg.get("daily_quota", 95)
    sent_today = tracker.get("sent_count", 0)
    
    # Check if sending to all numbers would exceed remaining quota
    phones_to_send = len(phone_list)
    if sent_today + phones_to_send > daily_quota:
        msg = f"Jio daily free limit reached ({sent_today}/{daily_quota}). Skipped to avoid extra charges."
        logger.warning(msg)
        return False, msg

    # Format concise stock alert SMS
    time_str = datetime.now().strftime("%H:%M IST")
    sms_text = (
        f"🚨 STOCK ALERT: {symbol}\n"
        f"Pattern: {pattern_name} ({grade})\n"
        f"Action: {action} @ ₹{price:,.2f}\n"
        f"Target: ₹{target:,.2f} | SL: ₹{sl:,.2f}\n"
        f"Vol: {vol_ratio}x | {time_str}"
    )

    success, message, sent_count = send_raw_sms(phone_list, sms_text)
    if success and sent_count > 0:
        tracker["sent_count"] = sent_today + sent_count
        history_item = {
            "symbol": symbol,
            "pattern": pattern_name,
            "action": action,
            "recipients_count": sent_count,
            "time": time_str,
            "timestamp": datetime.now().isoformat(),
        }
        tracker.setdefault("history", []).append(history_item)
        if len(tracker["history"]) > 50:
            tracker["history"] = tracker["history"][-50:]
        _save_tracker(tracker)
        logger.info(f"Dispatched Jio SMS alert for {symbol} to {sent_count} number(s) (Total sent: {tracker['sent_count']}/{daily_quota})")

    return success, message

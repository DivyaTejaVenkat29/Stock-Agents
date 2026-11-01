"use client";

import React, { useState, useEffect } from "react";
import {
  Smartphone,
  CheckCircle,
  AlertTriangle,
  Send,
  Save,
  RefreshCw,
  X,
  Info,
  ShieldCheck,
  WifiOff,
  Wifi,
  HelpCircle,
  Users,
} from "lucide-react";
import {
  fetchJioSmsStatus,
  updateJioSmsConfig,
  sendTestJioSms,
  type JioSmsStatusResponse,
} from "@/lib/api";

interface JioSmsGatewayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const JioSmsGatewayModal: React.FC<JioSmsGatewayModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [status, setStatus] = useState<JioSmsStatusResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [showNetworkGuide, setShowNetworkGuide] = useState(false);

  // Form Fields
  const [enabled, setEnabled] = useState(false);
  const [gatewayUrl, setGatewayUrl] = useState("http://192.168.1.100:8080/message");
  const [apiToken, setApiToken] = useState("");
  const [recipientPhonesInput, setRecipientPhonesInput] = useState("");
  const [minGrade, setMinGrade] = useState<"A+" | "A" | "B" | "ALL">("A+");
  const [dailyQuota, setDailyQuota] = useState(95);

  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Helper to split and clean phone numbers list
  const parsedPhoneList = recipientPhonesInput
    .split(/[\n,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const loadStatus = async () => {
    setIsLoading(true);
    try {
      const data = await fetchJioSmsStatus();
      setStatus(data);
      setEnabled(data.enabled);
      setGatewayUrl(data.gateway_url || "http://192.168.1.100:8080/message");
      
      // Load phone list (or fallback to single phone)
      if (data.recipient_phones && data.recipient_phones.length > 0) {
        setRecipientPhonesInput(data.recipient_phones.join(", "));
      } else if (data.recipient_phone) {
        setRecipientPhonesInput(data.recipient_phone);
      }
      
      setMinGrade(data.min_grade || "A+");
      setDailyQuota(data.daily_quota || 95);
    } catch (err: any) {
      console.warn("Could not load Jio SMS status:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadStatus();
      setFeedbackMsg(null);
    }
  }, [isOpen]);

  const handleSave = async () => {
    setIsSaving(true);
    setFeedbackMsg(null);
    try {
      await updateJioSmsConfig({
        enabled,
        gateway_url: gatewayUrl.trim(),
        api_token: apiToken.trim(),
        recipient_phones: parsedPhoneList,
        recipient_phone: parsedPhoneList[0] || "",
        min_grade: minGrade,
        daily_quota: Number(dailyQuota) || 95,
      });
      setFeedbackMsg({ text: `Settings saved! Registered ${parsedPhoneList.length} recipient number(s).`, type: "success" });
      await loadStatus();
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "Failed to save configuration", type: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestSms = async () => {
    if (parsedPhoneList.length === 0) {
      setFeedbackMsg({ text: "Please enter at least one recipient mobile number (e.g. +919876543210)", type: "error" });
      return;
    }
    setIsTesting(true);
    setFeedbackMsg(null);
    try {
      const res = await sendTestJioSms(
        parsedPhoneList,
        `✅ [Jio SIM Alert Test]: Connected successfully! Dispatched to ${parsedPhoneList.length} recipient(s) at ${new Date().toLocaleTimeString("en-IN")} IST`
      );
      if (res.success) {
        setFeedbackMsg({ 
          text: `${res.message} (Dispatched to ${res.sent_count || parsedPhoneList.length} phone(s))`, 
          type: "success" 
        });
        await loadStatus();
      } else {
        setFeedbackMsg({ text: res.message, type: "error" });
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err?.message || "Test dispatch failed", type: "error" });
    } finally {
      setIsTesting(false);
    }
  };

  if (!isOpen) return null;

  const quotaPercent = status ? Math.min(100, Math.round((status.sent_today / status.daily_quota) * 100)) : 0;
  const activePhoneCount = parsedPhoneList.length || 1;
  const estAlertsLeft = Math.floor((status?.remaining_today ?? dailyQuota) / activePhoneCount);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs font-mono">
      <div className="relative w-full max-w-xl rounded-2xl bg-slate-950 border border-cyan-500/30 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-cyan-950/60 via-slate-900 to-slate-950 border-b border-cyan-500/20">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-slate-100">Jio SIM Free Daily 100 SMS Gateway</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/40 flex items-center gap-1">
                  <Users className="h-3 w-3" /> Multi-Number Support
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Dispatches stock breakout alerts to all your phones using your Jio free plan
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Daily Quota Counter Bar */}
          <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Jio Daily Free SMS Tracker
              </span>
              <span className="font-bold text-cyan-400">
                {status?.sent_today || 0} / {status?.daily_quota || dailyQuota} Sent
                <span className="text-slate-500 font-normal ml-1">
                  ({status?.remaining_today ?? dailyQuota} SMS left • ~{estAlertsLeft} alerts for {activePhoneCount} phone{activePhoneCount > 1 ? "s" : ""})
                </span>
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  quotaPercent > 80 ? "bg-rose-500" : quotaPercent > 50 ? "bg-amber-400" : "bg-cyan-400"
                }`}
                style={{ width: `${quotaPercent}%` }}
              />
            </div>
            <p className="text-[10px] text-slate-400 flex items-center gap-1">
              <Info className="h-3 w-3 text-cyan-400 shrink-0" />
              Hard-capped at {dailyQuota} SMS/day across all recipients to strictly prevent extra telecom charges.
            </p>
          </div>

          {/* Troubleshooter for "no wifi connection:8080" */}
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 text-[11px] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <WifiOff className="h-4 w-4 text-amber-400 shrink-0" />
                <span>Fix &quot;no wifi connection:8080&quot; in Simple SMS Gateway</span>
              </div>
              <button
                type="button"
                onClick={() => setShowNetworkGuide(!showNetworkGuide)}
                className="text-[10px] text-cyan-400 hover:text-cyan-300 underline font-semibold cursor-pointer"
              >
                {showNetworkGuide ? "Hide Guide" : "Why this happens & Solution"}
              </button>
            </div>

            <p className="text-slate-300 text-[10px] leading-relaxed">
              This message appears because the phone is on <b>Mobile Data (4G/5G)</b> and not connected to an active local network. The app needs a local IP to receive HTTP commands from your PC.
            </p>

            {(showNetworkGuide || gatewayUrl.includes("no wifi connection")) && (
              <div className="pt-2 border-t border-amber-500/20 space-y-2 text-[10px] text-slate-300">
                <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800 space-y-1">
                  <div className="font-bold text-emerald-400 flex items-center gap-1">
                    <Wifi className="h-3.5 w-3.5" /> Method 1: Turn ON Phone Hotspot (Easiest & Fastest)
                  </div>
                  <ol className="list-decimal list-inside space-y-0.5 text-slate-400">
                    <li>On your Jio phone, turn <b>ON Personal Hotspot</b>.</li>
                    <li>Connect your PC/Laptop to your phone&apos;s Hotspot Wi-Fi.</li>
                    <li>
                      Set Gateway URL below to:{" "}
                      <code className="text-cyan-300 bg-slate-950 px-1 py-0.5 rounded cursor-pointer" onClick={() => setGatewayUrl("http://192.168.43.1:8080/message")}>
                        http://192.168.43.1:8080/message
                      </code>
                    </li>
                  </ol>
                </div>

                <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800 space-y-1">
                  <div className="font-bold text-cyan-400 flex items-center gap-1">
                    <HelpCircle className="h-3.5 w-3.5" /> Method 2: Same Home/Office Wi-Fi Router
                  </div>
                  <p className="text-slate-400">
                    Connect both your Phone and PC to the same Wi-Fi router. The phone will display its IP (e.g. <code className="text-cyan-300">http://192.168.1.15:8080/message</code>).
                  </p>
                </div>

                <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800 space-y-1">
                  <div className="font-bold text-violet-400">
                    Method 3: USB Cable (USB Tethering)
                  </div>
                  <p className="text-slate-400">
                    Plug phone to PC with USB cable &rarr; Enable <b>USB Tethering</b> in Settings &rarr; Gateway URL is usually{" "}
                    <code className="text-cyan-300 bg-slate-950 px-1 py-0.5 rounded cursor-pointer" onClick={() => setGatewayUrl("http://192.168.42.129:8080/message")}>
                      http://192.168.42.129:8080/message
                    </code>.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Settings Form */}
          <div className="space-y-3">
            {/* Master Toggle */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800">
              <div>
                <span className="font-bold text-slate-100 block">Enable Automated Jio SMS Alerts</span>
                <span className="text-[11px] text-slate-400">
                  Sends instant breakout alerts to all registered phone numbers simultaneously
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEnabled(!enabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                  enabled ? "bg-cyan-500" : "bg-slate-800"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                    enabled ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* Android Phone Gateway URL */}
            <div className="space-y-1">
              <label className="text-slate-300 font-semibold block text-[11px]">
                Android SMS Gateway Local URL:
              </label>
              <input
                type="text"
                value={gatewayUrl}
                onChange={(e) => setGatewayUrl(e.target.value)}
                placeholder="http://192.168.43.1:8080/message or http://192.168.1.100:8080/message"
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 placeholder-slate-600 focus:outline-hidden focus:border-cyan-500 font-mono text-xs"
              />
              <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                <span>Quick Fill:</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setGatewayUrl("http://192.168.43.1:8080/message")}
                    className="text-cyan-400 hover:underline cursor-pointer"
                  >
                    Hotspot IP (:8080)
                  </button>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => setGatewayUrl("http://192.168.42.129:8080/message")}
                    className="text-cyan-400 hover:underline cursor-pointer"
                  >
                    USB IP (:8080)
                  </button>
                </div>
              </div>
            </div>

            {/* Multiple Recipient Phone Numbers */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-slate-300 font-semibold block text-[11px] flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-cyan-400" />
                  Recipient Phone Numbers (Multiple Allowed):
                </label>
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-bold border border-slate-700">
                  {parsedPhoneList.length} Phone{parsedPhoneList.length !== 1 ? "s" : ""} Configured
                </span>
              </div>
              <textarea
                rows={2}
                value={recipientPhonesInput}
                onChange={(e) => setRecipientPhonesInput(e.target.value)}
                placeholder="+919876543210, +919123456789, +919988776655"
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 placeholder-slate-600 focus:outline-hidden focus:border-cyan-500 font-mono text-xs resize-y"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {parsedPhoneList.map((num, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 text-[10px] font-mono"
                  >
                    📱 {num}
                  </span>
                ))}
              </div>
              <span className="text-[10px] text-slate-500 block">
                Separate multiple numbers with commas or newlines. Include country code (e.g., <code className="text-slate-400">+91</code>).
              </span>
            </div>

            {/* Grid for Filter and Safe Cap */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-slate-300 font-semibold block text-[11px]">
                  Trigger Minimum Grade:
                </label>
                <select
                  value={minGrade}
                  onChange={(e: any) => setMinGrade(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 focus:outline-hidden focus:border-cyan-500 font-mono text-xs cursor-pointer"
                >
                  <option value="A+">Grade A+ Only (High Winrate)</option>
                  <option value="A">Grade A and Above</option>
                  <option value="B">Grade B and Above</option>
                  <option value="ALL">All Breakout Alerts</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-semibold block text-[11px]">
                  Daily Safe Limit (Max 98):
                </label>
                <input
                  type="number"
                  min={1}
                  max={98}
                  value={dailyQuota}
                  onChange={(e) => setDailyQuota(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 focus:outline-hidden focus:border-cyan-500 font-mono text-xs"
                />
              </div>
            </div>

            {/* Optional API Token */}
            <div className="space-y-1">
              <label className="text-slate-300 font-semibold block text-[11px]">
                API Token / Password (Optional):
              </label>
              <input
                type="password"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder="Leave blank if no password set in app"
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-100 placeholder-slate-600 focus:outline-hidden focus:border-cyan-500 font-mono text-xs"
              />
            </div>
          </div>

          {/* Feedback Message */}
          {feedbackMsg && (
            <div
              className={`p-3 rounded-xl border flex items-center gap-2 text-xs ${
                feedbackMsg.type === "success"
                  ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/30"
                  : "bg-rose-950/40 text-rose-300 border-rose-500/30"
              }`}
            >
              {feedbackMsg.type === "success" ? (
                <CheckCircle className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              )}
              <span>{feedbackMsg.text}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-slate-900/90 border-t border-slate-800">
          <button
            type="button"
            onClick={handleTestSms}
            disabled={isTesting || parsedPhoneList.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold transition-all disabled:opacity-50 cursor-pointer text-xs"
          >
            {isTesting ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5 text-cyan-400" />}
            <span>{isTesting ? "Dispatching..." : `Test SMS (${parsedPhoneList.length})`}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 transition-colors text-xs font-bold cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold transition-all shadow-md shadow-cyan-500/20 disabled:opacity-50 cursor-pointer text-xs"
            >
              {isSaving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>{isSaving ? "Saving..." : "Save Configuration"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default JioSmsGatewayModal;

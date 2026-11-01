"use client";

import { useEffect, useState } from "react";
import AppSidebar from "@/components/AppSidebar";
import Navbar from "@/components/Navbar";
import TerminalCommandPalette from "@/components/TerminalCommandPalette";
import type { Scenario, ScenarioMode } from "@/lib/types";

interface AppShellProps {
  children: React.ReactNode;
  symbol?: string;
  scenario?: ScenarioMode;
  effectiveScenario?: Scenario;
  loading?: boolean;
  onSearch?: (symbol: string) => void;
  onScenarioChange?: (scenario: ScenarioMode) => void;
}

export default function AppShell({
  children,
  symbol = "AAPL",
  scenario = "auto",
  effectiveScenario = "base",
  loading = false,
  onSearch,
  onScenarioChange,
}: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("qf_sidebar_collapsed");
      if (saved !== null) {
        setSidebarCollapsed(saved === "true");
      }
    } catch {
      // Ignore
    }
  }, []);

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Persistent / Collapsible Left Sidebar */}
      <AppSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelectStock={onSearch}
      />

      {/* Backdrop for Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden animate-in fade-in"
        />
      )}

      {/* Main Content Area Offset by Sidebar Width */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
          sidebarCollapsed ? "lg:pl-18" : "lg:pl-64"
        }`}
      >
        {/* Top Navbar */}
        <Navbar
          symbol={symbol}
          scenario={scenario}
          effectiveScenario={effectiveScenario}
          loading={loading}
          onSearch={onSearch}
          onScenarioChange={onScenarioChange}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        />

        {/* Page Content Body */}
        <main className="flex-1 px-3.5 py-4 sm:px-6 sm:py-6 max-w-7xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>

      {/* Global Bloomberg-Style Command Palette (Ctrl+K) */}
      <TerminalCommandPalette />
    </div>
  );
}

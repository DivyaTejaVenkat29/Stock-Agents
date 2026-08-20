"use client";

import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import SectorHeatmapPanel from "@/components/SectorHeatmapPanel";

export default function SectorHeatmapPage() {
  const router = useRouter();

  const handleSelectStock = (symbol: string) => {
    router.push(`/?symbol=${encodeURIComponent(symbol)}`);
  };

  return (
    <AppShell
      symbol="RELIANCE.NS"
      onSearch={(sym) => router.push(`/?symbol=${encodeURIComponent(sym)}`)}
    >
      <div className="space-y-4">
        <SectorHeatmapPanel onSelectStock={handleSelectStock} />

        <footer className="border-t border-border py-4 text-center text-xs text-muted-foreground">
          QF·Terminal · Live Sector Heatmap & Treemap Analytics · National Stock Exchange of India (NSE)
        </footer>
      </div>
    </AppShell>
  );
}

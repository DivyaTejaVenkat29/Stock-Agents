import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mainboard IPO Analyzer — NSE/BSE",
  description:
    "Professional Indian Mainboard IPO research terminal. AI-powered analysis, transparent scoring, valuation, risk assessment, and listing gain scenarios for NSE & BSE IPOs.",
};

export default function IpoAnalyzerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

"use client";

import { use } from "react";
import IpoDetailPage from "@/components/ipo-analyzer/IpoDetailPage";

export default function IpoDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const ipoId = parseInt(id, 10);

  if (isNaN(ipoId)) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-muted-foreground font-mono">Invalid IPO ID</p>
      </div>
    );
  }

  return <IpoDetailPage ipoId={ipoId} />;
}

function Pulse({ className }: { className: string }) {
  return <div className={`animate-pulse rounded bg-surface-2 ${className}`} aria-hidden />;
}

export function MetricCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading metrics">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="rounded-lg border border-line bg-surface-1 p-4">
          <Pulse className="h-3 w-2/3" />
          <Pulse className="mt-3 h-7 w-1/2" />
          <Pulse className="mt-2 h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div className="rounded-lg border border-line bg-surface-1 p-4" aria-label="Loading chart">
      <Pulse className="h-4 w-64" />
      <Pulse className="mt-2 h-3 w-40" />
      <Pulse className="mt-4 h-72 w-full" />
    </div>
  );
}

export function NewsSkeleton() {
  return (
    <div className="rounded-lg border border-line bg-surface-1" aria-label="Loading news">
      <div className="border-b border-line px-4 py-3">
        <Pulse className="h-4 w-32" />
      </div>
      <div className="space-y-4 p-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i}>
            <Pulse className="h-3.5 w-full" />
            <Pulse className="mt-1.5 h-3.5 w-4/5" />
            <Pulse className="mt-2 h-3 w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SimulatorSkeleton() {
  return (
    <div className="rounded-lg border border-line bg-surface-1 p-4" aria-label="Loading simulator">
      <Pulse className="h-4 w-40" />
      <Pulse className="mt-4 h-2 w-full" />
      <Pulse className="mt-4 h-2 w-full" />
      <Pulse className="mt-4 h-10 w-full" />
    </div>
  );
}

"use client";

import React from "react";
import { Filter, RotateCcw, Search, X } from "lucide-react";

interface PageFilterBarProps {
  title?: string;
  badgeCount?: number;
  badgeLabel?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  onResetFilters?: () => void;
  hasActiveFilters?: boolean;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export default function PageFilterBar({
  title,
  badgeCount,
  badgeLabel = "items",
  searchValue,
  onSearchChange,
  searchPlaceholder = "Filter results…",
  onResetFilters,
  hasActiveFilters = false,
  children,
  actions,
  className = "",
}: PageFilterBarProps) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface-1/70 backdrop-blur-md p-3 shadow-xs transition-all ${className}`}
    >
      {/* Left: Title, Badge Count, and Search Bar */}
      <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
        {title && (
          <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground shrink-0 mr-1">
            <Filter className="h-3.5 w-3.5 text-rev" />
            <span>{title}</span>
          </div>
        )}

        {typeof badgeCount === "number" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 border border-border/70 px-2 py-0.5 text-[11px] font-mono text-muted-foreground shrink-0">
            <strong className="text-foreground font-bold">{badgeCount}</strong>
            <span>{badgeLabel}</span>
          </span>
        )}

        {onSearchChange && (
          <div className="relative flex-1 min-w-[180px] max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchValue || ""}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-8 w-full rounded-lg border border-border bg-surface-2/70 pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus:border-rev focus:bg-background focus:outline-none transition-colors font-mono"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                title="Clear search"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Middle: Custom Controls / Dropdowns / Pills */}
      {children && (
        <div className="flex flex-wrap items-center gap-2">
          {children}
        </div>
      )}

      {/* Right: Actions / Reset */}
      <div className="flex items-center gap-2 shrink-0">
        {hasActiveFilters && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="flex items-center gap-1 rounded-lg border border-border/80 bg-surface-2/60 hover:bg-surface-3 px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            title="Reset to default filters"
          >
            <RotateCcw className="h-3 w-3 text-rev" />
            <span>Reset</span>
          </button>
        )}
        {actions}
      </div>
    </div>
  );
}

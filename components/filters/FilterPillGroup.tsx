"use client";

import React from "react";

export interface FilterOption<T = string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
}

interface FilterPillGroupProps<T = string> {
  options: FilterOption<T>[];
  selectedId: T;
  onChange: (id: T) => void;
  size?: "sm" | "md";
  className?: string;
}

export default function FilterPillGroup<T extends string = string>({
  options,
  selectedId,
  onChange,
  size = "sm",
  className = "",
}: FilterPillGroupProps<T>) {
  return (
    <div
      className={`inline-flex items-center rounded-lg border border-border bg-surface-2/60 p-0.5 text-xs font-medium ${className}`}
    >
      {options.map((opt) => {
        const isSelected = opt.id === selectedId;
        const Icon = opt.icon;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`flex items-center gap-1.5 rounded-md transition-all font-mono ${
              size === "sm" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"
            } ${
              isSelected
                ? "bg-background text-foreground font-semibold shadow-xs border border-border/80"
                : "text-muted-foreground hover:text-foreground hover:bg-surface-3/50"
            }`}
          >
            {Icon && (
              <Icon
                className={`h-3 w-3 ${
                  isSelected ? "text-rev" : "text-muted-foreground"
                }`}
              />
            )}
            <span>{opt.label}</span>
            {typeof opt.count === "number" && (
              <span
                className={`rounded-full px-1.5 py-0.2 text-[9px] ${
                  isSelected
                    ? "bg-rev/20 text-rev font-bold"
                    : "bg-surface-3 text-muted-foreground"
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

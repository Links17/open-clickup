"use client";

import {
  LIFECYCLE_COLORS,
  LIFECYCLE_LABELS,
  PRODUCT_LIFECYCLES,
  type ProductLifecycle,
  normalizeProductLifecycle,
} from "@/lib/product-lifecycle";
import { cn } from "@/lib/utils";

export function LifecycleBadge({
  lifecycle,
  className,
}: {
  lifecycle?: string | null;
  className?: string;
}) {
  const value = normalizeProductLifecycle(lifecycle);
  return (
    <span
      className={cn(
        "inline-flex h-4 shrink-0 items-center justify-center rounded px-1.5 text-[10px] font-semibold text-white",
        className,
      )}
      style={{ backgroundColor: LIFECYCLE_COLORS[value] }}
      title={LIFECYCLE_LABELS[value]}
    >
      {LIFECYCLE_LABELS[value]}
    </span>
  );
}

export function LifecyclePicker({
  value,
  onChange,
}: {
  value: ProductLifecycle;
  onChange: (lifecycle: ProductLifecycle) => void;
}) {
  return (
    <div className="flex flex-wrap justify-end gap-1">
      {PRODUCT_LIFECYCLES.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onChange(item)}
          className={cn(
            "inline-flex h-6 items-center justify-center rounded px-1.5 text-[11px] font-semibold",
            value === item ? "text-white" : "bg-cu-hover text-cu-text-secondary hover:text-cu-text",
          )}
          style={value === item ? { backgroundColor: LIFECYCLE_COLORS[item] } : undefined}
        >
          {LIFECYCLE_LABELS[item]}
        </button>
      ))}
    </div>
  );
}

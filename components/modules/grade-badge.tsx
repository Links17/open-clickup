"use client";

import { GRADE_COLORS, type ProductGrade, normalizeProductGrade } from "@/lib/product-grade";
import { cn } from "@/lib/utils";

export function GradeBadge({
  grade,
  className,
}: {
  grade?: string | null;
  className?: string;
}) {
  const value = normalizeProductGrade(grade);
  return (
    <span
      className={cn(
        "inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded px-1 text-[10px] font-bold text-white",
        className,
      )}
      style={{ backgroundColor: GRADE_COLORS[value] }}
      title={value}
    >
      {value}
    </span>
  );
}

export function GradePicker({
  value,
  onChange,
}: {
  value: ProductGrade;
  onChange: (grade: ProductGrade) => void;
}) {
  const grades: ProductGrade[] = ["S", "A", "B", "C"];
  return (
    <div className="flex gap-1">
      {grades.map((g) => (
        <button
          key={g}
          type="button"
          onClick={() => onChange(g)}
          className={cn(
            "inline-flex h-6 min-w-6 items-center justify-center rounded px-1.5 text-[11px] font-bold",
            value === g ? "text-white" : "bg-cu-hover text-cu-text-secondary hover:text-cu-text",
          )}
          style={value === g ? { backgroundColor: GRADE_COLORS[g] } : undefined}
        >
          {g}
        </button>
      ))}
    </div>
  );
}

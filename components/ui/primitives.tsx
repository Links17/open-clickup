"use client";

import { Flag } from "lucide-react";
import { cn } from "@/lib/utils";
import { PRIORITY_CONFIG } from "@/lib/constants";
import { Priority } from "@/lib/enums";
import { differenceInCalendarDays, format, isToday, isTomorrow, isYesterday } from "date-fns";
import { useI18n } from "@/lib/i18n";

export function PriorityFlag({
  priority,
  className,
  muted,
}: {
  priority: Priority | null;
  className?: string;
  muted?: boolean;
}) {
  if (!priority) {
    return (
      <Flag
        className={cn("h-3.5 w-3.5 text-cu-text-tertiary", className)}
        strokeWidth={1.75}
      />
    );
  }
  const cfg = PRIORITY_CONFIG[priority];
  return (
    <Flag
      className={cn("h-3.5 w-3.5", muted && "opacity-90", className)}
      style={{ color: cfg.color, fill: cfg.color }}
      strokeWidth={1.75}
    />
  );
}

export function StatusDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      className={cn("inline-block h-2.5 w-2.5 rounded-full", className)}
      style={{ backgroundColor: color }}
    />
  );
}

export function StatusBadge({
  name,
  color,
  className,
}: {
  name: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide",
        className,
      )}
      style={{ color, backgroundColor: `${color}1f` }}
    >
      {name}
    </span>
  );
}

export function TagChip({ name, color, className }: { name: string; color: string; className?: string }) {
  return (
    <span
      title={name}
      className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium", className)}
      style={{ color, backgroundColor: `${color}22` }}
    >
      {name}
    </span>
  );
}

export function DelayBadge({
  status,
  className,
}: {
  status: "delayed" | "ok" | null;
  className?: string;
}) {
  const { t } = useI18n();
  if (!status) return <span className={cn("text-[12px] text-cu-text-tertiary", className)}>—</span>;
  if (status === "delayed") {
    return (
      <span className={cn("inline-flex items-center text-[12px] font-medium text-cu-urgent", className)}>
        {t("delay.overdue")}
      </span>
    );
  }
  return (
    <span className={cn("inline-flex items-center text-[12px] font-medium text-[#2ecd6f]", className)}>
      {t("delay.ok")}
    </span>
  );
}

export function DueDate({
  date,
  done,
  delayed,
  tone = "due",
  className,
}: {
  date: Date | string | null;
  done?: boolean;
  delayed?: boolean;
  /** `due` can go red/orange; `date` is just a calendar value (start dates). */
  tone?: "due" | "date";
  className?: string;
}) {
  const { t, dateLocale } = useI18n();
  if (!date) return null;
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = differenceInCalendarDays(d, new Date());
  const overdue = tone === "due" && (Boolean(delayed) || (diff < 0 && !done));
  const soon = tone === "due" && (diff === 0 || diff === 1);

  let label: string;
  if (isToday(d)) label = t("date.today");
  else if (isTomorrow(d)) label = t("date.tomorrow");
  else if (isYesterday(d)) label = t("date.yesterday");
  else label = format(d, "MMM d", { locale: dateLocale });

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs whitespace-nowrap",
        overdue ? "text-cu-urgent font-medium" : soon && !done ? "text-[#ff7800]" : "text-cu-text-secondary",
        className,
      )}
    >
      {label}
    </span>
  );
}

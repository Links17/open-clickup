"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatDuration, todayWorkDate, weekRemainingSeconds, elapsedWeekdays } from "@/lib/time";
import {
  HOURS_PERIODS,
  columnSeconds,
  periodBounds,
  periodColumns,
  periodContains,
  shiftPeriodAnchor,
  type HoursPeriod,
} from "@/lib/hours-period";
import { useMyTimesheet, useProductTimesheet, useWorkspaceTimesheet } from "@/lib/hooks";
import { useWorkspace } from "@/components/workspace-context";
import { useT } from "@/lib/i18n";
import { isHoursLead } from "@/lib/roles";
import { cn } from "@/lib/utils";

function hoursLabel(seconds: number): string {
  if (seconds <= 0) return "—";
  const h = seconds / 3600;
  return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
}

export function WeekTimesheet() {
  const t = useT();
  const { workspace } = useWorkspace();
  const today = todayWorkDate();
  const { from, to } = periodBounds("week", today);
  const dates = periodColumns("week", from, to).map((c) => c.key);
  const mine = useMyTimesheet(from, to);

  const capMinutes = mine.data?.capMinutes ?? workspace.dailyHourCapMinutes ?? 600;
  const filled = (mine.data?.days ?? []).reduce((sum, d) => sum + d.seconds, 0);
  const remaining = weekRemainingSeconds({ filledSeconds: filled, capMinutes, from, to, today });
  const quota = elapsedWeekdays(from, to, today) * capMinutes * 60;
  const byDate = Object.fromEntries((mine.data?.days ?? []).map((d) => [d.date, d.seconds]));

  return (
    <section className="mb-6 rounded-lg border border-cu-border p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-cu-text">{t("home.timesheet")}</h2>
        <p className="text-[12px] text-cu-text-secondary">
          {t("time.weekFilled", { filled: formatDuration(filled), quota: formatDuration(quota) })}
          {" · "}
          {t("time.remaining", { hours: formatDuration(remaining) })}
        </p>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {dates.map((d) => {
          const sec = byDate[d] ?? 0;
          const capSec = capMinutes * 60;
          const isToday = d === today;
          const short = d.slice(5);
          return (
            <div
              key={d}
              className={cn(
                "rounded-md border px-1.5 py-1 text-center",
                isToday ? "border-cu-purple" : "border-cu-border/70",
                sec > 0 && sec < capSec && "bg-cu-hover",
              )}
            >
              <div className="text-[10px] text-cu-text-tertiary">{short}</div>
              <div className="text-[12px] tabular-nums text-cu-text">{hoursLabel(sec)}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function periodLabel(period: HoursPeriod, from: string, to: string): string {
  if (period === "week") return `${from} – ${to}`;
  if (period === "year") return `${from.slice(0, 4)} – ${to.slice(0, 4)}`;
  return from.slice(0, 4);
}

function columnLabel(period: HoursPeriod, label: string, t: (key: string, vars?: Record<string, string | number>) => string): string {
  if (period === "month") return t("hours.monthCol", { n: label });
  return label;
}

function PeriodSwitcher({
  period,
  onPeriod,
  onShift,
  onThisPeriod,
  from,
  to,
  onCurrent,
}: {
  period: HoursPeriod;
  onPeriod: (period: HoursPeriod) => void;
  onShift: (delta: number) => void;
  onThisPeriod: () => void;
  from: string;
  to: string;
  onCurrent: boolean;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-md border border-cu-border p-0.5">
        {HOURS_PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPeriod(p)}
            className={cn(
              "rounded px-2 py-1 text-[12px]",
              period === p ? "bg-cu-hover-strong text-cu-text" : "text-cu-text-secondary hover:bg-cu-hover",
            )}
          >
            {t(`common.${p}`)}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1 text-[12px] text-cu-text-secondary">
        <button
          type="button"
          onClick={() => onShift(-1)}
          className="rounded p-1 hover:bg-cu-hover"
          title={t("time.prevPeriod")}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[7.5rem] text-center tabular-nums text-cu-text">
          {periodLabel(period, from, to)}
        </span>
        <button
          type="button"
          onClick={() => onShift(1)}
          className="rounded p-1 hover:bg-cu-hover"
          title={t("time.nextPeriod")}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
        {!onCurrent ? (
          <button
            type="button"
            onClick={onThisPeriod}
            className="rounded px-1.5 py-0.5 text-cu-purple hover:bg-cu-hover"
          >
            {t("time.thisPeriod")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function TeamWeekTimesheet({ showPeriodSwitch = false }: { showPeriodSwitch?: boolean }) {
  const t = useT();
  const { currentUser, workspace } = useWorkspace();
  const today = todayWorkDate();
  const [period, setPeriod] = useState<HoursPeriod>("week");
  const [anchor, setAnchor] = useState(today);
  const visiblePeriod = showPeriodSwitch ? period : "week";
  const visibleAnchor = showPeriodSwitch ? anchor : today;
  const range = useMemo(() => periodBounds(visiblePeriod, visibleAnchor), [visiblePeriod, visibleAnchor]);
  const columns = useMemo(
    () => periodColumns(visiblePeriod, range.from, range.to),
    [visiblePeriod, range.from, range.to],
  );
  const role = workspace.members.find((m) => m.user.id === currentUser.id)?.role;
  const isLead = isHoursLead(role);
  const team = useWorkspaceTimesheet(range.from, range.to, isLead);
  const capMinutes = team.data?.capMinutes ?? workspace.dailyHourCapMinutes ?? 600;
  const onCurrent = periodContains(range, today);

  if (!isLead) return null;

  return (
    <section className="rounded-lg border border-cu-border p-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-cu-text">{t("time.teamWeek")}</p>
        {showPeriodSwitch ? (
          <PeriodSwitcher
            period={visiblePeriod}
            onPeriod={setPeriod}
            onShift={(delta) => setAnchor((cur) => shiftPeriodAnchor(visiblePeriod, cur, delta))}
            onThisPeriod={() => setAnchor(today)}
            from={range.from}
            to={range.to}
            onCurrent={onCurrent}
          />
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-[12px]">
          <thead>
            <tr className="text-cu-text-tertiary">
              <th className="sticky left-0 z-10 bg-cu-panel py-1 pr-2 font-medium">{t("filter.assignee")}</th>
              {columns.map((col) => (
                <th key={col.key} className="px-1 py-1 text-center font-medium tabular-nums">
                  {columnLabel(visiblePeriod, col.label, t)}
                </th>
              ))}
              <th className="py-1 pl-2 text-right font-medium">{t("time.total")}</th>
            </tr>
          </thead>
          <tbody>
            {(team.data?.members ?? []).map((m) => {
              const periodSum = columns.reduce((sum, col) => sum + columnSeconds(m.days, col), 0);
              const gap = weekRemainingSeconds({
                filledSeconds: periodSum,
                capMinutes,
                from: range.from,
                to: range.to,
                today,
              });
              return (
                <tr key={m.userId} className="border-t border-cu-border/60">
                  <td className="sticky left-0 z-10 bg-cu-panel py-1.5 pr-2 text-cu-text">{m.name}</td>
                  {columns.map((col) => {
                    const sec = columnSeconds(m.days, col);
                    const dayCap = capMinutes * 60 * Math.max(1, elapsedWeekdays(col.from, col.to, col.to));
                    const under = sec > 0 && sec < dayCap;
                    return (
                      <td
                        key={col.key}
                        className={cn(
                          "px-1 py-1.5 text-center tabular-nums",
                          under ? "text-cu-text-secondary" : "text-cu-text",
                        )}
                        title={under ? t("time.unfilled") : undefined}
                      >
                        {hoursLabel(sec)}
                      </td>
                    );
                  })}
                  <td className="py-1.5 pl-2 text-right tabular-nums text-cu-text">
                    {formatDuration(periodSum)}
                    {gap > 0 ? (
                      <span className="ml-1 text-cu-text-tertiary">({formatDuration(gap)})</span>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ProductTimesheet() {
  const t = useT();
  const { currentUser, workspace } = useWorkspace();
  const today = todayWorkDate();
  const [period, setPeriod] = useState<HoursPeriod>("week");
  const [anchor, setAnchor] = useState(today);
  const range = useMemo(() => periodBounds(period, anchor), [period, anchor]);
  const columns = useMemo(() => periodColumns(period, range.from, range.to), [period, range.from, range.to]);
  const role = workspace.members.find((m) => m.user.id === currentUser.id)?.role;
  const isLead = isHoursLead(role);
  const sheet = useProductTimesheet(range.from, range.to, isLead);
  const onCurrent = periodContains(range, today);

  if (!isLead) return null;

  return (
    <section className="rounded-lg border border-cu-border p-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-cu-text">{t("hours.tabProduct")}</p>
        <PeriodSwitcher
          period={period}
          onPeriod={setPeriod}
          onShift={(delta) => setAnchor((cur) => shiftPeriodAnchor(period, cur, delta))}
          onThisPeriod={() => setAnchor(today)}
          from={range.from}
          to={range.to}
          onCurrent={onCurrent}
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-[12px]">
          <thead>
            <tr className="text-cu-text-tertiary">
              <th className="sticky left-0 z-10 bg-cu-panel py-1 pr-2 font-medium">{t("hours.byProduct")}</th>
              {columns.map((col) => (
                <th key={col.key} className="px-1 py-1 text-center font-medium tabular-nums">
                  {columnLabel(period, col.label, t)}
                </th>
              ))}
              <th className="py-1 pl-2 text-right font-medium">{t("time.total")}</th>
            </tr>
          </thead>
          <tbody>
            {(sheet.data?.products ?? []).map((p) => {
              const periodSum = columns.reduce((sum, col) => sum + columnSeconds(p.days, col), 0);
              return (
                <tr key={p.productId} className="border-t border-cu-border/60">
                  <td className="sticky left-0 z-10 bg-cu-panel py-1.5 pr-2 text-cu-text">
                    {p.name || t("hours.unassigned")}
                  </td>
                  {columns.map((col) => (
                    <td key={col.key} className="px-1 py-1.5 text-center tabular-nums text-cu-text">
                      {hoursLabel(columnSeconds(p.days, col))}
                    </td>
                  ))}
                  <td className="py-1.5 pl-2 text-right tabular-nums text-cu-text">{formatDuration(periodSum)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

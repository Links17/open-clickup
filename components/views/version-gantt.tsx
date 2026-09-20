"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  eachDayOfInterval,
  differenceInCalendarDays,
  format,
  isToday,
  isWeekend,
  startOfDay,
  addDays,
} from "date-fns";
import { cn } from "@/lib/utils";
import { StatusCircle, type StatusLike } from "@/components/menus/status-control";
import { useI18n } from "@/lib/i18n";
import { useScrollGanttToToday } from "@/lib/gantt-scroll";

const DAY_W = 34;
const NAME_W = 260;

function ymd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export type VersionGanttItem = {
  id: string;
  name: string;
  startAt: Date | string | null;
  targetLaunchAt: Date | string | null;
  status: StatusLike;
};

export type VersionDatePatch = { startAt?: string | null; targetLaunchAt?: string | null };

type DragMode = "move" | "resize-start" | "resize-end";

export function VersionGantt({
  versions,
  spaceId,
  onReschedule,
}: {
  versions: VersionGanttItem[];
  spaceId: string;
  onReschedule: (id: string, patch: VersionDatePatch) => void;
}) {
  const { t, dateLocale } = useI18n();

  const { start, days } = useMemo(() => {
    const dates: Date[] = [];
    for (const v of versions) {
      if (v.startAt) dates.push(new Date(v.startAt));
      if (v.targetLaunchAt) dates.push(new Date(v.targetLaunchAt));
    }
    const today = startOfDay(new Date());
    let min = dates.length ? new Date(Math.min(...dates.map((d) => +d))) : today;
    let max = dates.length ? new Date(Math.max(...dates.map((d) => +d))) : addDays(today, 14);
    min = startOfDay(addDays(min < today ? min : today, -3));
    max = startOfDay(addDays(max > today ? max : today, 7));
    return { start: min, days: eachDayOfInterval({ start: min, end: max }) };
  }, [versions]);
  const scrollerRef = useScrollGanttToToday(start, DAY_W);

  const months = useMemo(() => {
    const out: { label: string; span: number }[] = [];
    for (const d of days) {
      const label = format(d, "MMMM yyyy", { locale: dateLocale });
      const last = out[out.length - 1];
      if (last && last.label === label) last.span += 1;
      else out.push({ label, span: 1 });
    }
    return out;
  }, [days, dateLocale]);

  return (
    <div ref={scrollerRef} className="flex-1 overflow-auto">
      <div className="inline-block min-w-full">
        <div className="sticky top-0 z-20 flex bg-cu-bg">
          <div
            className="sticky left-0 z-30 shrink-0 border-b border-r border-cu-border bg-cu-bg"
            style={{ width: NAME_W }}
          >
            <div className="flex h-[44px] items-end px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-cu-text-tertiary">
              {t("col.name")}
            </div>
          </div>
          <div>
            <div className="flex border-b border-cu-border">
              {months.map((m, i) => (
                <div
                  key={i}
                  className="shrink-0 px-2 py-1 text-[11px] font-semibold text-cu-text-secondary"
                  style={{ width: m.span * DAY_W }}
                >
                  {m.label}
                </div>
              ))}
            </div>
            <div className="flex border-b border-cu-border">
              {days.map((d) => (
                <div
                  key={+d}
                  className={cn(
                    "shrink-0 text-center text-[10px] leading-tight",
                    isWeekend(d) ? "bg-cu-sidebar/50 text-cu-text-tertiary" : "text-cu-text-secondary",
                  )}
                  style={{ width: DAY_W }}
                >
                  <div className="pt-0.5">{format(d, "EEEEE", { locale: dateLocale })}</div>
                  <div className={cn(isToday(d) && "mx-auto flex h-4 w-4 items-center justify-center rounded-full bg-cu-purple text-white")}>
                    {format(d, "d")}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div>
          {versions.map((version) => (
            <VersionRow
              key={version.id}
              version={version}
              href={`/s/${spaceId}?folder=${version.id}`}
              start={start}
              days={days}
              onReschedule={onReschedule}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function VersionRow({
  version,
  href,
  start,
  days,
  onReschedule,
}: {
  version: VersionGanttItem;
  href: string;
  start: Date;
  days: Date[];
  onReschedule: (id: string, patch: VersionDatePatch) => void;
}) {
  const s = version.startAt
    ? startOfDay(new Date(version.startAt))
    : version.targetLaunchAt
      ? startOfDay(new Date(version.targetLaunchAt))
      : null;
  const e = version.targetLaunchAt ? startOfDay(new Date(version.targetLaunchAt)) : s;

  const baseOffset = s ? differenceInCalendarDays(s, start) : 0;
  const baseSpan = s && e ? differenceInCalendarDays(e, s) + 1 : 0;

  const [drag, setDrag] = useState<{ mode: DragMode; dd: number } | null>(null);
  const suppressClick = useRef(false);

  let offset = baseOffset;
  let span = baseSpan;
  if (drag) {
    if (drag.mode === "move") offset = baseOffset + drag.dd;
    else if (drag.mode === "resize-end") span = Math.max(1, baseSpan + drag.dd);
    else {
      offset = baseOffset + Math.min(drag.dd, baseSpan - 1);
      span = Math.max(1, baseSpan - drag.dd);
    }
  }

  function beginDrag(mode: DragMode, ev: React.PointerEvent) {
    if (!s || !e) return;
    ev.preventDefault();
    ev.stopPropagation();
    const startX = ev.clientX;
    let moved = false;
    const onMove = (m: PointerEvent) => {
      const dd = Math.round((m.clientX - startX) / DAY_W);
      if (Math.abs(m.clientX - startX) > 3) moved = true;
      setDrag({ mode, dd });
    };
    const onUp = (u: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const dd = Math.round((u.clientX - startX) / DAY_W);
      setDrag(null);
      if (!moved || dd === 0) return;
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      commit(mode, dd);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function commit(mode: DragMode, dd: number) {
    if (!s || !e) return;
    const patch: VersionDatePatch = {};
    if (mode === "move") {
      patch.startAt = ymd(addDays(s, dd));
      patch.targetLaunchAt = ymd(addDays(e, dd));
    } else if (mode === "resize-end") {
      const newEnd = addDays(e, dd);
      patch.targetLaunchAt = ymd(newEnd < s ? s : newEnd);
    } else {
      const newStart = addDays(s, dd);
      patch.startAt = ymd(newStart > e ? e : newStart);
    }
    onReschedule(version.id, patch);
  }

  return (
    <div className="flex border-b border-cu-border/60 hover:bg-cu-hover/40">
      <div
        className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-cu-border bg-cu-bg px-3"
        style={{ width: NAME_W }}
      >
        <StatusCircle status={version.status} size={14} />
        <Link href={href} className="truncate text-left text-[13px] hover:text-cu-purple">
          {version.name}
        </Link>
      </div>
      <div className="relative" style={{ width: days.length * DAY_W, height: 38 }}>
        <div className="absolute inset-0 flex">
          {days.map((d) => (
            <div
              key={+d}
              className={cn("shrink-0 border-r border-cu-border/30", isWeekend(d) && "bg-cu-sidebar/40")}
              style={{ width: DAY_W }}
            />
          ))}
        </div>
        {span > 0 && (
          <Link
            href={href}
            className={cn(
              "group/bar absolute top-1/2 flex h-5 -translate-y-1/2 cursor-grab items-center gap-1 rounded-full px-2 text-[11px] font-medium text-white shadow-sm hover:brightness-95 active:cursor-grabbing",
              drag && "z-10 ring-2 ring-white/60",
            )}
            style={{
              left: offset * DAY_W + 3,
              width: span * DAY_W - 6,
              backgroundColor: version.status.color,
            }}
            onPointerDown={(ev) => beginDrag("move", ev)}
            onClick={(ev) => {
              if (suppressClick.current) ev.preventDefault();
            }}
          >
            <span
              onPointerDown={(ev) => beginDrag("resize-start", ev)}
              className="absolute left-0 top-0 h-full w-2 cursor-ew-resize rounded-l-full opacity-0 group-hover/bar:opacity-100"
            />
            <span className="truncate">{version.name}</span>
            <span
              onPointerDown={(ev) => beginDrag("resize-end", ev)}
              className="absolute right-0 top-0 h-full w-2 cursor-ew-resize rounded-r-full opacity-0 group-hover/bar:opacity-100"
            />
          </Link>
        )}
      </div>
    </div>
  );
}

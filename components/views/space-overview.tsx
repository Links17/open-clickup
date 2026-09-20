"use client";

import { useState, type SyntheticEvent } from "react";
import Link from "next/link";
import { ChartNoAxesGantt, ClipboardList, FolderPlus, LayoutDashboard, List as ListIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSpaceOverview, useUpdateFolder } from "@/lib/hooks";
import { useWorkspace } from "@/components/workspace-context";
import { StatusControl, type StatusLike } from "@/components/menus/status-control";
import { DateControl } from "@/components/menus/date-control";
import { VersionGantt } from "@/components/views/version-gantt";
import { EmptyState } from "@/components/ui/empty-state";
import { DueDate } from "@/components/ui/primitives";
import { Avatar, AvatarStack } from "@/components/ui/avatar";
import { formatDuration } from "@/lib/time";
import { useT } from "@/lib/i18n";
import type { SpaceOverview } from "@/lib/space-overview";
import type { EffortStats } from "@/lib/overview-stats";

function ymd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatSignedDuration(seconds: number) {
  if (seconds === 0) return formatDuration(0);
  const sign = seconds > 0 ? "+" : "−";
  return `${sign}${formatDuration(Math.abs(seconds))}`;
}

function progressPct(stats: EffortStats) {
  if (stats.total === 0) return 0;
  return Math.round((stats.completed / stats.total) * 100);
}

function stopNav(e: SyntheticEvent) {
  e.stopPropagation();
}

function KpiRow({ stats }: { stats: EffortStats }) {
  const t = useT();
  const items = [
    { label: t("overview.progress"), value: `${stats.completed}/${stats.total}`, hint: `${progressPct(stats)}%` },
    { label: t("overview.estimate"), value: formatDuration(stats.estimateMinutes * 60) },
    { label: t("overview.logged"), value: formatDuration(stats.loggedSeconds) },
    { label: t("overview.variance"), value: formatSignedDuration(stats.varianceSeconds) },
    { label: t("overview.overdue"), value: String(stats.overdue) },
  ];
  return (
    <div className="mb-4 grid grid-cols-2 gap-2">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border border-cu-border bg-cu-panel px-3 py-2">
          <div className="text-[11px] text-cu-text-tertiary">{item.label}</div>
          <div className="mt-0.5 text-[15px] font-semibold text-cu-text">{item.value}</div>
          {item.hint && <div className="text-[11px] text-cu-text-secondary">{item.hint}</div>}
        </div>
      ))}
    </div>
  );
}

function FolderCard({
  folder,
  spaceId,
  statuses,
  onStatus,
  onStart,
  onEnd,
}: {
  folder: SpaceOverview["folders"][number];
  spaceId: string;
  statuses: StatusLike[];
  onStatus: (statusId: string) => void;
  onStart: (date: Date | null) => void;
  onEnd: (date: Date | null) => void;
}) {
  const t = useT();
  const allDone = folder.stats.total > 0 && folder.stats.completed === folder.stats.total;
  const href = `/s/${spaceId}?folder=${folder.id}`;
  return (
    <div
      className="rounded-lg border p-3"
      style={{
        background: `color-mix(in srgb, ${folder.status.color} 12%, var(--cu-panel))`,
        borderColor: `color-mix(in srgb, ${folder.status.color} 22%, transparent)`,
      }}
    >
      <div className="flex items-center gap-1.5">
        <div onClick={stopNav} onPointerDown={stopNav}>
          <StatusControl current={folder.status} statuses={statuses} onChange={onStatus} variant="badge" />
        </div>
        <Link href={href} className="min-w-0 flex-1 truncate text-left text-[13px] font-medium text-cu-text hover:underline">
          {folder.name}
        </Link>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2" onClick={stopNav} onPointerDown={stopNav}>
        <DateControl value={folder.startAt} onChange={onStart} done={allDone} placeholder={t("overview.setStart")}>
          {folder.startAt ? (
            <DueDate date={folder.startAt} tone="date" />
          ) : (
            <span className="text-[12px] text-cu-text-tertiary">{t("overview.setStart")}</span>
          )}
        </DateControl>
        <span className="text-[11px] text-cu-text-tertiary">–</span>
        <DateControl value={folder.targetLaunchAt} onChange={onEnd} done={allDone} placeholder={t("overview.setEnd")}>
          {folder.targetLaunchAt ? (
            <DueDate date={folder.targetLaunchAt} done={allDone} tone="due" />
          ) : (
            <span className="text-[12px] text-cu-text-tertiary">{t("overview.setEnd")}</span>
          )}
        </DateControl>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cu-hover">
        <div className="h-full rounded-full bg-cu-purple" style={{ width: `${progressPct(folder.stats)}%` }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-cu-text-secondary">
        <span>
          {folder.stats.completed}/{folder.stats.total} · {formatDuration(folder.stats.estimateMinutes * 60)} /{" "}
          {formatDuration(folder.stats.loggedSeconds)}
        </span>
        {(folder.assignees?.length ?? 0) > 0 && <AvatarStack users={folder.assignees} size="xs" max={4} />}
      </div>
      {folder.launchOverdue && <div className="mt-1 text-[11px] font-medium text-cu-urgent">{t("overview.overdue")}</div>}
    </div>
  );
}

function PeopleTable({ people }: { people: SpaceOverview["people"] }) {
  const t = useT();
  if (people.length === 0) return null;
  return (
    <div className="mb-6">
      <div className="mb-2 text-[12px] font-medium text-cu-text-tertiary">{t("overview.people")}</div>
      <div className="divide-y divide-cu-border overflow-hidden rounded-lg border border-cu-border">
        {people.map((p) => (
          <div key={p.userId} className="flex items-center gap-3 px-3 py-2">
            <Avatar user={p} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] text-cu-text">{p.name}</div>
              <div className="text-[11px] text-cu-text-tertiary">
                {p.taskCount} {t("overview.assigned")} · {p.activeCount} {t("overview.inProgress")}
              </div>
            </div>
            <div className="shrink-0 text-right text-[13px] font-medium tabular-nums text-cu-text">
              {formatDuration(p.loggedSeconds)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ListLinks({ lists }: { lists: SpaceOverview["lists"] }) {
  const t = useT();
  if (lists.length === 0) {
    return <EmptyState icon={<ClipboardList className="h-6 w-6" />} title={t("overview.noTasks")} />;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {lists.map((list) => (
        <Link
          key={list.id}
          href={`/l/${list.id}`}
          className="flex items-center gap-1.5 rounded-md border border-cu-border bg-cu-panel px-2.5 py-1.5 text-[13px] text-cu-text hover:bg-cu-hover"
        >
          <ListIcon className="h-3.5 w-3.5 text-cu-text-tertiary" />
          {list.name}
        </Link>
      ))}
    </div>
  );
}

export type SpaceOverviewTab = "overview" | "gantt";

export function SpaceOverviewPage({
  spaceId,
  folderId,
  hideChrome = false,
  hideTabs = false,
  tab: tabProp,
  onTabChange,
}: {
  spaceId: string;
  folderId?: string | null;
  hideChrome?: boolean;
  hideTabs?: boolean;
  tab?: SpaceOverviewTab;
  onTabChange?: (tab: SpaceOverviewTab) => void;
}) {
  const { data, isLoading, error } = useSpaceOverview(spaceId, folderId);
  const { workspace } = useWorkspace();
  const updateFolder = useUpdateFolder();
  const t = useT();
  const [internalTab, setInternalTab] = useState<SpaceOverviewTab>("overview");
  const tab = tabProp ?? internalTab;

  function setTab(next: SpaceOverviewTab) {
    onTabChange?.(next);
    if (tabProp === undefined) setInternalTab(next);
  }

  if (isLoading && !data) {
    return <div className="flex h-full items-center justify-center text-sm text-cu-text-secondary">{t("common.loading")}</div>;
  }
  if (error || !data) {
    return <div className="flex h-full items-center justify-center text-sm text-cu-text-secondary">{t("overview.loadFailed")}</div>;
  }

  const focus = data.folder;
  const statuses = workspace.moduleStatuses;
  const ganttVersions = (focus ? [focus] : data.folders).map((f) => ({
    id: f.id,
    name: f.name,
    startAt: f.startAt,
    targetLaunchAt: f.targetLaunchAt,
    status: f.status,
  }));
  const hasVersionBar = ganttVersions.some((v) => v.startAt || v.targetLaunchAt);

  function patchFolder(id: string, patch: { statusId?: string; startAt?: string | null; targetLaunchAt?: string | null }) {
    updateFolder.mutate({ folderId: id, patch });
  }

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      {!hideChrome && (
        <>
          <div className="flex items-center gap-2 px-4 pt-3">
            <span className="flex items-center gap-1.5 text-[13px] text-cu-text-secondary">
              <span
                className="flex h-4 w-4 items-center justify-center rounded text-[10px] font-bold text-white"
                style={{ backgroundColor: data.space.color }}
              >
                {data.space.icon ?? data.space.name[0]}
              </span>
              <Link href={`/s/${data.space.id}`} className="hover:text-cu-text">
                {data.space.name}
              </Link>
              {focus && (
                <>
                  <span className="text-cu-text-tertiary">/</span>
                  <span className="text-cu-text">{focus.name}</span>
                </>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 px-4 pt-1">
            <h1 className="text-lg font-semibold text-cu-text">{focus ? focus.name : data.space.name}</h1>
            {focus && (
              <>
                <StatusControl
                  current={focus.status}
                  statuses={statuses}
                  variant="badge"
                  onChange={(statusId) => patchFolder(focus.id, { statusId })}
                />
                <DateControl
                  value={focus.startAt}
                  onChange={(d) => patchFolder(focus.id, { startAt: d ? ymd(d) : null })}
                  placeholder={t("overview.setStart")}
                />
                <span className="text-[12px] text-cu-text-tertiary">–</span>
                <DateControl
                  value={focus.targetLaunchAt}
                  onChange={(d) => patchFolder(focus.id, { targetLaunchAt: d ? ymd(d) : null })}
                  tone="due"
                  placeholder={t("overview.setEnd")}
                />
              </>
            )}
          </div>
        </>
      )}

      {!hideTabs && (
        <div className={cn("flex items-center gap-0.5 border-b border-cu-border px-3", hideChrome ? "mt-0" : "mt-2")}>
          {(
            [
              ["overview", t("overview.title"), <LayoutDashboard key="o" className="h-4 w-4" />],
              ["gantt", t("overview.gantt"), <ChartNoAxesGantt key="g" className="h-4 w-4" />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "flex items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] transition-colors",
                tab === id ? "border-cu-purple font-medium text-cu-text" : "border-transparent text-cu-text-secondary hover:text-cu-text",
              )}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>
      )}

      {tab === "overview" ? (
        <div className="min-w-0 flex-1 overflow-auto p-4">
          <KpiRow stats={data.stats} />
          {!focus && (
            <>
              {data.folders.length === 0 ? (
                <EmptyState icon={<FolderPlus className="h-6 w-6" />} title={t("overview.noFolders")} />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {data.folders.map((folder) => (
                    <FolderCard
                      key={folder.id}
                      folder={folder}
                      spaceId={spaceId}
                      statuses={statuses}
                      onStatus={(statusId) => patchFolder(folder.id, { statusId })}
                      onStart={(d) => patchFolder(folder.id, { startAt: d ? ymd(d) : null })}
                      onEnd={(d) => patchFolder(folder.id, { targetLaunchAt: d ? ymd(d) : null })}
                    />
                  ))}
                </div>
              )}
              {data.lists.some((l) => !l.folderId) && (
                <div className="mt-6">
                  <div className="mb-2 text-[12px] font-medium text-cu-text-tertiary">{t("overview.lists")}</div>
                  <ListLinks lists={data.lists.filter((l) => !l.folderId)} />
                </div>
              )}
            </>
          )}

          {focus && (
            <div className="mt-2">
              <PeopleTable people={data.people} />
              <div className="mb-2 text-[12px] font-medium text-cu-text-tertiary">{t("overview.lists")}</div>
              <ListLinks lists={focus.lists} />
            </div>
          )}
        </div>
      ) : ganttVersions.length === 0 ? (
        <EmptyState icon={<FolderPlus className="h-6 w-6" />} title={t("overview.noFolders")} />
      ) : !hasVersionBar ? (
        <EmptyState icon={<ChartNoAxesGantt className="h-6 w-6" />} title={t("overview.noVersionDates")} />
      ) : (
        <VersionGantt versions={ganttVersions} spaceId={spaceId} onReschedule={(id, patch) => patchFolder(id, patch)} />
      )}
    </div>
  );
}

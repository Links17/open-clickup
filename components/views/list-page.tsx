"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  List as ListIcon,
  Kanban,
  Calendar as CalendarIcon,
  ChartNoAxesGantt,
  Table2,
  Plus,
  Search,
  Ellipsis,
  Star,
  ClipboardList,
  FileText,
  SearchX,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import { TemplatePicker } from "@/components/views/template-picker";
import { useList, useCreateTask, useToggleFavorite } from "@/lib/hooks";
import { useWorkspace } from "@/components/workspace-context";
import { apiSend } from "@/lib/api";
import { ViewType } from "@/lib/enums";
import { EMPTY_VIEW_STATE, applyViewState, type ViewState } from "@/lib/view-state";
import { FilterMenu, SortMenu, GroupMenu } from "@/components/views/filter-sort";
import { ListView } from "@/components/views/list-view";
import { BoardView } from "@/components/views/board-view";
import { CalendarView } from "@/components/views/calendar-view";
import { GanttView } from "@/components/views/gantt-view";
import { TableView } from "@/components/views/table-view";
import { PlanningView } from "@/components/views/planning-view";
import { TaskModal } from "@/components/task/task-modal";
import { isPlanningListKind } from "@/lib/list-kind";
import { StatusManager } from "@/components/status/status-manager";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { displayLabel, useT } from "@/lib/i18n";
import { openTaskStack } from "@/lib/task-stack";

const VIEW_ICON: Record<ViewType, React.ReactNode> = {
  LIST: <ListIcon className="h-4 w-4" />,
  BOARD: <Kanban className="h-4 w-4" />,
  CALENDAR: <CalendarIcon className="h-4 w-4" />,
  GANTT: <ChartNoAxesGantt className="h-4 w-4" />,
  TABLE: <Table2 className="h-4 w-4" />,
};

function vsFromConfig(config: unknown): ViewState {
  if (config && typeof config === "object") {
    const c = config as Partial<ViewState>;
    return {
        filters: {
          priorities: c.filters?.priorities ?? [],
          assignees: c.filters?.assignees ?? [],
          tags: c.filters?.tags ?? [],
          modules: c.filters?.modules ?? [],
        },
      sort: { field: c.sort?.field ?? null, dir: c.sort?.dir ?? "asc" },
      groupBy: c.groupBy ?? "status",
    };
  }
  return EMPTY_VIEW_STATE;
}

export function ListPage({ listId }: { listId: string }) {
  const { data, isLoading, error } = useList(listId);
  const create = useCreateTask(listId);
  const t = useT();
  const { favorites } = useWorkspace();
  const toggleFav = useToggleFavorite();
  const isFav = favorites.includes(listId);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const taskParam = searchParams.get("task");
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [planningDocId, setPlanningDocId] = useState<string | null>(null);
  const [openStack, setOpenStack] = useState<string[]>([]);
  const [statusMgr, setStatusMgr] = useState(false);
  const [templatePicker, setTemplatePicker] = useState(false);
  const [vs, setVs] = useState<ViewState>(EMPTY_VIEW_STATE);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const views = data?.list.views ?? [];
  const activeView = views.find((v) => v.id === activeViewId) ?? views[0];

  // initialize the active view + load its persisted config once data arrives
  useEffect(() => {
    if (!activeViewId && views.length) {
      setActiveViewId(views[0].id);
      setVs(vsFromConfig(views[0].config));
    }
  }, [views, activeViewId]);

  function selectView(view: { id: string; config: unknown }) {
    setActiveViewId(view.id);
    setVs(vsFromConfig(view.config)); // load — does NOT trigger a save
  }

  function updateVs(next: ViewState) {
    setVs(next);
    if (!activeViewId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      apiSend(`/api/views/${activeViewId}`, "PATCH", { config: next }).catch(() => {});
    }, 500);
  }

  // open the task modal when navigated with ?task=ID (e.g. from command palette)
  useEffect(() => {
    if (!taskParam || !data) return;
    if (isPlanningListKind(data.list.kind)) {
      setPlanningDocId(taskParam);
      return;
    }
    setOpenStack(openTaskStack(taskParam));
  }, [taskParam, data]);

  useEffect(() => {
    if (!data || !isPlanningListKind(data.list.kind)) return;
    const ids = data.tasks.map((t) => t.id);
    setPlanningDocId((cur) => {
      if (taskParam && ids.includes(taskParam)) return taskParam;
      if (cur && ids.includes(cur)) return cur;
      return ids[0] ?? null;
    });
  }, [data, taskParam]);

  function openTask(id: string, parentId?: string) {
    setOpenStack(openTaskStack(id, parentId));
  }

  function closeTask() {
    setOpenStack([]);
    if (taskParam) router.replace(pathname);
  }

  const shownData = useMemo(
    () => (data ? { ...data, tasks: applyViewState(data.tasks, vs) } : data),
    [data, vs],
  );

  async function addTask() {
    if (!data) return;
    const planning = isPlanningListKind(data.list.kind);
    const task = await create.mutateAsync({
      listId,
      name: planning ? t("list.newDoc") : t("list.newTask"),
      statusId: data.list.statuses[0]?.id,
    });
    if (planning) setPlanningDocId(task.id);
    else setOpenStack(openTaskStack(task.id));
  }

  // global "c" keyboard shortcut → create a task in this list
  useEffect(() => {
    const handler = () => void addTask();
    window.addEventListener("create-task", handler);
    return () => window.removeEventListener("create-task", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, listId]);

  if (isLoading) return <PageSkeleton />;
  if (error || !data)
    return (
      <div className="flex h-full items-center justify-center text-sm text-cu-text-secondary">
        {t("list.loadFailed")}
      </div>
    );

  const { list } = data;
  const isPlanning = isPlanningListKind(list.kind);

  return (
    <div className="flex h-full flex-col">
      {/* breadcrumb / title bar */}
      <div className="flex items-center gap-2 px-4 pt-3">
        <span className="flex items-center gap-1.5 text-[13px] text-cu-text-secondary">
          <span
            className="flex h-4 w-4 items-center justify-center rounded text-[10px] font-bold text-white"
            style={{ backgroundColor: list.space.color }}
          >
            {list.space.icon ?? list.space.name[0]}
          </span>
          {list.space.name}
          {list.folder && <span className="text-cu-text-tertiary">/ {list.folder.name}</span>}
        </span>
      </div>
      <div className="flex items-center gap-2 px-4 pt-1">
        <h1 className="text-lg font-semibold text-cu-text">{list.name}</h1>
        <button
          onClick={() => toggleFav.mutate(listId)}
          aria-label={isFav ? t("list.removeFromFavorites") : t("list.addToFavorites")}
          className={cn("hover:text-[#ffcc00]", isFav ? "text-[#ffcc00]" : "text-cu-text-tertiary")}
        >
          <Star className={cn("h-4 w-4", isFav && "fill-current")} />
        </button>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button className="rounded p-1 text-cu-text-tertiary hover:bg-cu-hover">
              <Ellipsis className="h-4 w-4" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              sideOffset={4}
              align="start"
              className="z-50 min-w-[180px] rounded-lg border border-cu-border bg-cu-panel p-1 shadow-lg"
            >
              <DropdownMenu.Item
                onSelect={() => setStatusMgr(true)}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] outline-none hover:bg-cu-hover"
              >
                {t("status.editStatuses")}
              </DropdownMenu.Item>
              {!isPlanning && (
                <DropdownMenu.Item
                  onSelect={() => setTemplatePicker(true)}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] outline-none hover:bg-cu-hover"
                >
                  {t("list.newFromTemplate")}
                </DropdownMenu.Item>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      <div className="flex items-center justify-between border-b border-cu-border px-3">
        {isPlanning ? (
          <div className="px-3 py-2 text-[13px] text-cu-text-secondary">{t("nav.hintPLANNING")}</div>
        ) : (
          <div className="flex items-center gap-0.5">
            {list.views.map((v) => (
              <button
                key={v.id}
                onClick={() => selectView(v)}
                className={cn(
                  "flex items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] transition-colors",
                  activeView?.id === v.id
                    ? "border-cu-purple font-medium text-cu-text"
                    : "border-transparent text-cu-text-secondary hover:text-cu-text",
                )}
              >
                {VIEW_ICON[v.type]}
                {displayLabel(t, v.name)}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1 text-cu-text-secondary">
          {!isPlanning && (
            <>
              <GroupMenu state={vs} onChange={updateVs} />
              <FilterMenu state={vs} onChange={updateVs} tasks={data.tasks} />
              <SortMenu state={vs} onChange={updateVs} listKind={list.kind} />
            </>
          )}
          <button
            onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
            className="rounded p-1.5 hover:bg-cu-hover"
            title={t("common.search")}
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            onClick={addTask}
            className="ml-1 flex items-center gap-1 rounded bg-cu-purple px-2.5 py-1.5 text-[13px] font-medium text-white hover:bg-cu-purple-dark"
          >
            <Plus className="h-4 w-4" /> {isPlanning ? t("list.addDoc") : t("list.addTask")}
          </button>
        </div>
      </div>

      {isPlanning ? (
        data.tasks.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title={t("list.emptyPlanningTitle")}
            subtitle={t("list.emptyPlanningHint")}
            action={
              <button
                onClick={addTask}
                className="flex items-center gap-1 rounded-md bg-cu-purple px-3 py-1.5 text-[13px] font-medium text-white hover:bg-cu-purple-dark"
              >
                <Plus className="h-4 w-4" /> {t("list.addDoc")}
              </button>
            }
          />
        ) : planningDocId ? (
          <PlanningView
            listId={listId}
            tasks={data.tasks}
            selectedId={planningDocId}
            onSelect={setPlanningDocId}
          />
        ) : null
      ) : shownData && shownData.tasks.length === 0 ? (
        data.tasks.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title={t("list.emptyTitle")}
            subtitle={t("list.emptyHint")}
            action={
              <button
                onClick={addTask}
                className="flex items-center gap-1 rounded-md bg-cu-purple px-3 py-1.5 text-[13px] font-medium text-white hover:bg-cu-purple-dark"
              >
                <Plus className="h-4 w-4" /> {t("list.addTask")}
              </button>
            }
          />
        ) : (
          <EmptyState
            icon={<SearchX className="h-6 w-6" />}
            title={t("list.noMatchTitle")}
            subtitle={t("list.noMatchHint")}
          />
        )
      ) : (
        <>
          {activeView?.type === "LIST" && <ListView data={shownData!} onOpenTask={openTask} groupBy={vs.groupBy} />}
          {activeView?.type === "BOARD" && <BoardView data={shownData!} onOpenTask={openTask} groupBy={vs.groupBy} />}
          {activeView?.type === "CALENDAR" && <CalendarView data={shownData!} onOpenTask={openTask} />}
          {activeView?.type === "GANTT" && <GanttView data={shownData!} onOpenTask={openTask} />}
          {activeView?.type === "TABLE" && <TableView data={shownData!} onOpenTask={openTask} groupBy={vs.groupBy} />}
        </>
      )}

      {!isPlanning && openStack.length > 0 && (
        <TaskModal stack={openStack} listId={listId} onClose={closeTask} onStackChange={setOpenStack} />
      )}
      {statusMgr && (
        <StatusManager listId={listId} statuses={data.list.statuses} onClose={() => setStatusMgr(false)} />
      )}
      {templatePicker && (
        <TemplatePicker
          listId={listId}
          onClose={() => setTemplatePicker(false)}
          onCreated={(taskId) => setOpenStack(openTaskStack(taskId))}
        />
      )}
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-3 p-6">
      <div className="h-7 w-56 animate-pulse rounded bg-cu-hover" />
      <div className="h-9 w-full animate-pulse rounded bg-cu-hover" />
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="h-9 w-full animate-pulse rounded bg-cu-hover/60" />
      ))}
    </div>
  );
}

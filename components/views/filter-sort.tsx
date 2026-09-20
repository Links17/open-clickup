"use client";

import * as Popover from "@radix-ui/react-popover";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { SlidersHorizontal, ArrowUpDown, Check, ArrowUp, ArrowDown, X, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ViewState, SortField, GroupBy } from "@/lib/view-state";
import { countActiveFilters } from "@/lib/view-state";
import { PRIORITY_ORDER } from "@/lib/constants";
import { PriorityFlag } from "@/components/ui/primitives";
import { Avatar } from "@/components/ui/avatar";
import { useWorkspace } from "@/components/workspace-context";
import type { TaskWithRelations } from "@/lib/queries";
import { useT } from "@/lib/i18n";
import { isEffortListKind } from "@/lib/list-kind";

const SORT_KEYS = ["priority", "startDate", "dueDate", "timeEstimate", "name", "created"] as const;
const SORT_I18N: Record<(typeof SORT_KEYS)[number], string> = {
  priority: "filter.priority",
  startDate: "filter.startDate",
  dueDate: "filter.dueDate",
  timeEstimate: "filter.estimate",
  name: "filter.name",
  created: "filter.created",
};

export function FilterMenu({
  state,
  onChange,
  tasks,
}: {
  state: ViewState;
  onChange: (s: ViewState) => void;
  tasks: TaskWithRelations[];
}) {
  const { workspace } = useWorkspace();
  const t = useT();
  const members = workspace.members.map((m) => m.user);
  const count = countActiveFilters(state);

  // available tags = union across loaded tasks
  const tagMap = new Map<string, { id: string; name: string; color: string }>();
  for (const t of tasks)
    for (const tg of t.tags) tagMap.set(tg.tagId, { id: tg.tagId, name: tg.tag.name, color: tg.tag.color });
  const tags = [...tagMap.values()];

  function toggle<T>(arr: T[], v: T): T[] {
    return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
  }

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          className={cn(
            "flex items-center gap-1.5 rounded px-2 py-1.5 text-[13px] hover:bg-cu-hover",
            count > 0 ? "text-cu-purple" : "text-cu-text-secondary",
          )}
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span className="hidden sm:inline">{t("filter.filter")}</span>
          {count > 0 && (
            <span className="rounded-full bg-cu-purple px-1.5 text-[10px] font-semibold text-white">{count}</span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="end"
          className="z-50 max-h-[420px] w-[260px] overflow-y-auto rounded-lg border border-cu-border bg-cu-panel p-2 shadow-lg"
        >
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-cu-text-tertiary">{t("filter.priority")}</span>
            {count > 0 && (
              <button
                onClick={() => onChange({ ...state, filters: { priorities: [], assignees: [], tags: [], modules: [] } })}
                className="flex items-center gap-0.5 text-[11px] text-cu-text-tertiary hover:text-cu-urgent"
              >
                <X className="h-3 w-3" /> {t("common.clear")}
              </button>
            )}
          </div>
          {PRIORITY_ORDER.map((p) => (
            <Row
              key={p}
              active={state.filters.priorities.includes(p)}
              onClick={() => onChange({ ...state, filters: { ...state.filters, priorities: toggle(state.filters.priorities, p) } })}
            >
              <PriorityFlag priority={p} />
              {t(`priority.${p}`)}
            </Row>
          ))}

          <div className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wide text-cu-text-tertiary">{t("filter.assignee")}</div>
          {members.map((u) => (
            <Row
              key={u.id}
              active={state.filters.assignees.includes(u.id)}
              onClick={() => onChange({ ...state, filters: { ...state.filters, assignees: toggle(state.filters.assignees, u.id) } })}
            >
              <Avatar user={u} size="sm" />
              {u.name}
            </Row>
          ))}

          {tags.length > 0 && (
            <>
              <div className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wide text-cu-text-tertiary">{t("filter.tags")}</div>
              {tags.map((tag) => (
                <Row
                  key={tag.id}
                  active={state.filters.tags.includes(tag.id)}
                  onClick={() => onChange({ ...state, filters: { ...state.filters, tags: toggle(state.filters.tags, tag.id) } })}
                >
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: tag.color }} />
                  {tag.name}
                </Row>
              ))}
            </>
          )}

          {workspace.modules.length > 0 && (
            <>
              <div className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wide text-cu-text-tertiary">{t("filter.module")}</div>
              {workspace.modules.map((m) => (
                <Row
                  key={m.id}
                  active={(state.filters.modules ?? []).includes(m.id)}
                  onClick={() =>
                    onChange({
                      ...state,
                      filters: { ...state.filters, modules: toggle(state.filters.modules ?? [], m.id) },
                    })
                  }
                >
                  {m.name}
                </Row>
              ))}
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Row({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-cu-hover"
    >
      {children}
      {active && <Check className="ml-auto h-3.5 w-3.5 text-cu-purple" />}
    </button>
  );
}

const GROUP_KEYS: GroupBy[] = ["status", "assignee", "priority", "module", "none"];
const GROUP_I18N: Record<GroupBy, string> = {
  status: "filter.status",
  assignee: "filter.assignee",
  priority: "filter.priority",
  module: "filter.module",
  none: "filter.none",
};

export function GroupMenu({
  state,
  onChange,
}: {
  state: ViewState;
  onChange: (s: ViewState) => void;
}) {
  const t = useT();
  const active = state.groupBy !== "status";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          className={cn(
            "flex items-center gap-1.5 rounded px-2 py-1.5 text-[13px] hover:bg-cu-hover",
            active ? "text-cu-purple" : "text-cu-text-secondary",
          )}
        >
          <Layers className="h-4 w-4" />
          <span className="hidden sm:inline">{t("filter.group", { by: t(GROUP_I18N[state.groupBy]) })}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          sideOffset={6}
          align="end"
          className="z-50 min-w-[180px] rounded-lg border border-cu-border bg-cu-panel p-1 shadow-lg"
        >
          <div className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-cu-text-tertiary">{t("filter.groupBy")}</div>
          {GROUP_KEYS.map((g) => (
            <DropdownMenu.Item
              key={g}
              onSelect={(e) => { e.preventDefault(); onChange({ ...state, groupBy: g }); }}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] outline-none hover:bg-cu-hover"
            >
              {t(GROUP_I18N[g])}
              {state.groupBy === g && <Check className="ml-auto h-3.5 w-3.5 text-cu-purple" />}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function SortMenu({
  state,
  onChange,
  listKind,
}: {
  state: ViewState;
  onChange: (s: ViewState) => void;
  listKind?: string | null;
}) {
  const t = useT();
  const active = state.sort.field;
  const keys = listKind && !isEffortListKind(listKind) ? SORT_KEYS.filter((k) => k !== "timeEstimate") : SORT_KEYS;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          className={cn(
            "flex items-center gap-1.5 rounded px-2 py-1.5 text-[13px] hover:bg-cu-hover",
            active ? "text-cu-purple" : "text-cu-text-secondary",
          )}
        >
          <ArrowUpDown className="h-4 w-4" />
          <span className="hidden sm:inline">{active ? t(SORT_I18N[active]) : t("filter.sort")}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          sideOffset={6}
          align="end"
          className="z-50 min-w-[200px] rounded-lg border border-cu-border bg-cu-panel p-1 shadow-lg"
        >
          {keys.map((f) => (
            <DropdownMenu.Item
              key={f}
              onSelect={(e) => {
                e.preventDefault();
                onChange({ ...state, sort: { field: f, dir: state.sort.dir } });
              }}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] outline-none hover:bg-cu-hover"
            >
              {t(SORT_I18N[f])}
              {active === f && <Check className="ml-auto h-3.5 w-3.5 text-cu-purple" />}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-cu-border" />
          <DropdownMenu.Item
            onSelect={(e) => {
              e.preventDefault();
              onChange({ ...state, sort: { ...state.sort, dir: state.sort.dir === "asc" ? "desc" : "asc" } });
            }}
            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] outline-none hover:bg-cu-hover"
          >
            {state.sort.dir === "asc" ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}
            {state.sort.dir === "asc" ? t("filter.ascending") : t("filter.descending")}
          </DropdownMenu.Item>
          {active && (
            <DropdownMenu.Item
              onSelect={(e) => {
                e.preventDefault();
                onChange({ ...state, sort: { field: null, dir: "asc" } });
              }}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] text-cu-text-secondary outline-none hover:bg-cu-hover"
            >
              <X className="h-3.5 w-3.5" /> {t("filter.clearSort")}
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

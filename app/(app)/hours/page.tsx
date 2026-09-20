"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Boxes, Check, ChevronDown, Clock, Search, SlidersHorizontal, Table2, Users, X } from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { format } from "date-fns";
import { useWorkspaceHours } from "@/lib/hooks";
import { ProductTimesheet, TeamWeekTimesheet } from "@/components/timesheet/week-strip";
import { Avatar } from "@/components/ui/avatar";
import { StatusCircle } from "@/components/menus/status-control";
import { formatDuration } from "@/lib/time";
import { useI18n, useT } from "@/lib/i18n";
import { useWorkspace } from "@/components/workspace-context";
import { isHoursLead } from "@/lib/roles";
import { cn } from "@/lib/utils";
import type { StatusType } from "@/lib/enums";
import {
  filterHoursItems,
  summarizeHours,
  type HoursOverview,
  type HoursPerson,
  type HoursTaskItem,
  type LoadBand,
} from "@/lib/hours-stats";

function formatSignedDuration(seconds: number) {
  if (seconds === 0) return formatDuration(0);
  const sign = seconds > 0 ? "+" : "−";
  return `${sign}${formatDuration(Math.abs(seconds))}`;
}

function pct(rate: number | null) {
  if (rate == null) return "—";
  return `${Math.round(rate * 100)}%`;
}

function avgDays(n: number | null) {
  if (n == null) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

const LOAD_COLOR: Record<LoadBand, string> = {
  light: "#87909e",
  ok: "#7b68ee",
  busy: "#ff7800",
  over: "#f50000",
};

function FilterMenu({
  icon,
  label,
  active,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={cn(
            "flex items-center gap-1.5 rounded px-2 py-1.5 text-[13px] hover:bg-cu-hover",
            active ? "text-cu-purple" : "text-cu-text-secondary",
          )}
        >
          {icon}
          <span className="hidden max-w-[9rem] truncate sm:inline">{label}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          sideOffset={6}
          align="end"
          className="z-50 max-h-[320px] min-w-[180px] overflow-y-auto rounded-lg border border-cu-border bg-cu-panel p-1 shadow-lg"
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function FilterItem({
  active,
  onSelect,
  children,
}: {
  active: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] outline-none hover:bg-cu-hover"
    >
      {children}
      {active ? <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-cu-purple" /> : null}
    </DropdownMenu.Item>
  );
}

export default function HoursPage() {
  const t = useT();
  const { currentUser, workspace } = useWorkspace();
  const [tab, setTab] = useState<"analysis" | "team" | "product">("analysis");
  const { data, isLoading, isError } = useWorkspaceHours();
  const role = workspace.members.find((m) => m.user.id === currentUser.id)?.role;
  const isLead = isHoursLead(role);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className={cn("mx-auto px-6 py-8", tab === "analysis" ? "max-w-5xl" : "max-w-6xl")}>
        <div className="mb-4">
          <h1 className="text-2xl font-bold text-cu-text">{t("hours.title")}</h1>
          <p className="mt-1 text-[13px] text-cu-text-secondary">{t("hours.hint")}</p>
        </div>

        <div className="mb-6 flex items-center gap-0.5 border-b border-cu-border">
          {(
            [
              ["analysis", t("hours.tabAnalysis"), <Clock key="a" className="h-4 w-4" />],
              ["team", t("hours.tabTeam"), <Table2 key="t" className="h-4 w-4" />],
              ["product", t("hours.tabProduct"), <Boxes key="p" className="h-4 w-4" />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "flex items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] transition-colors",
                tab === id
                  ? "border-cu-purple font-medium text-cu-text"
                  : "border-transparent text-cu-text-secondary hover:text-cu-text",
              )}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        {tab === "analysis" ? (
          <>
            {isLoading && <p className="text-[13px] text-cu-text-tertiary">{t("common.loading")}</p>}
            {isError && <p className="text-[13px] text-cu-urgent">{t("hours.loadFailed")}</p>}
            {data && <HoursBody data={data} />}
          </>
        ) : tab === "team" ? (
          isLead ? (
            <TeamWeekTimesheet showPeriodSwitch />
          ) : (
            <p className="text-[13px] text-cu-text-tertiary">{t("hours.teamLeadOnly")}</p>
          )
        ) : isLead ? (
          <ProductTimesheet />
        ) : (
          <p className="text-[13px] text-cu-text-tertiary">{t("hours.productLeadOnly")}</p>
        )}
      </div>
    </div>
  );
}

function HoursBody({ data }: { data: HoursOverview }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [personId, setPersonId] = useState("all");
  const [productId, setProductId] = useState("all");
  const [scope, setScope] = useState<"all" | "open" | "delayed">("open");
  const [expanded, setExpanded] = useState<string | null>(null);

  const peopleOptions = useMemo(() => {
    const map = new Map<string, HoursTaskItem["assignees"][number]>();
    for (const item of data.items) {
      for (const a of item.assignees) map.set(a.id, a);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [data.items]);

  const productOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of data.items) {
      map.set(item.productId ?? "_none", item.productName ?? "");
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => (a.name || "\uffff").localeCompare(b.name || "\uffff"));
  }, [data.items]);

  const filteredItems = useMemo(
    () =>
      filterHoursItems(data.items, {
        personId: personId === "all" ? null : personId,
        productId: productId === "all" ? null : productId,
        scope,
        query,
      }),
    [data.items, personId, productId, scope, query],
  );

  const view = useMemo(
    () => summarizeHours(filteredItems, { capMinutes: data.capMinutes }),
    [filteredItems, data.capMinutes],
  );

  const empty = data.items.length === 0;
  if (empty) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-cu-border py-16 text-center">
        <Clock className="h-8 w-8 text-cu-text-tertiary" />
        <p className="text-[14px] font-medium text-cu-text">{t("hours.none")}</p>
      </div>
    );
  }

  const personLabel = peopleOptions.find((p) => p.id === personId)?.name ?? t("hours.allPeople");
  const productLabel =
    productId === "all"
      ? t("hours.allProducts")
      : productOptions.find((p) => p.id === productId)?.name || t("hours.unassigned");
  const scopeLabel =
    scope === "open" ? t("hours.scopeOpen") : scope === "delayed" ? t("hours.scopeDelayed") : t("hours.scopeAll");

  const remainingMinutes = filteredItems
    .filter((item) => item.open)
    .reduce((sum, item) => sum + (item.timeEstimate ?? 0), 0);
  const dueSoonMinutes = filteredItems
    .filter((item) => item.dueSoon)
    .reduce((sum, item) => sum + (item.timeEstimate ?? 0), 0);
  const overloaded = view.people.filter((p) => p.load === "over").length;
  const kpis = [
    { label: t("hours.currentlyOverdue"), value: String(view.schedule.currentlyOverdue) },
    { label: t("hours.delayedCount"), value: String(view.schedule.delayedCount) },
    { label: t("hours.avgDelayDays"), value: avgDays(view.schedule.avgDelayDays) },
    { label: t("hours.onTimeRate"), value: pct(view.schedule.onTimeRate) },
    { label: t("hours.remaining"), value: formatDuration(remainingMinutes * 60) },
    { label: t("hours.dueSoon"), value: formatDuration(dueSoonMinutes * 60) },
    { label: t("hours.logged"), value: formatDuration(view.effort.loggedSeconds) },
    { label: t("hours.overCount"), value: String(overloaded) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1">
        <div className="flex min-w-[16rem] flex-1 items-center gap-2 rounded-md border border-cu-border bg-cu-panel px-2.5 py-1.5 text-[13px] text-cu-text-tertiary focus-within:border-cu-border-strong">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("hours.search")}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-cu-text outline-none placeholder:text-cu-text-tertiary"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="rounded p-0.5 text-cu-text-tertiary hover:bg-cu-hover hover:text-cu-text"
              title={t("common.clear")}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <div className="flex items-center text-cu-text-secondary">
          <FilterMenu
            icon={<Users className="h-4 w-4" />}
            label={personId === "all" ? t("hours.filterPerson") : personLabel}
            active={personId !== "all"}
          >
            <FilterItem active={personId === "all"} onSelect={() => setPersonId("all")}>
              {t("hours.allPeople")}
            </FilterItem>
            {peopleOptions.map((p) => (
              <FilterItem key={p.id} active={personId === p.id} onSelect={() => setPersonId(p.id)}>
                <Avatar user={p} size="sm" />
                {p.name}
              </FilterItem>
            ))}
          </FilterMenu>
          <FilterMenu
            icon={<Boxes className="h-4 w-4" />}
            label={productId === "all" ? t("hours.filterProduct") : productLabel}
            active={productId !== "all"}
          >
            <FilterItem active={productId === "all"} onSelect={() => setProductId("all")}>
              {t("hours.allProducts")}
            </FilterItem>
            {productOptions.map((p) => (
              <FilterItem key={p.id} active={productId === p.id} onSelect={() => setProductId(p.id)}>
                {p.name || t("hours.unassigned")}
              </FilterItem>
            ))}
          </FilterMenu>
          <FilterMenu icon={<SlidersHorizontal className="h-4 w-4" />} label={scopeLabel} active={scope !== "open"}>
            <FilterItem active={scope === "open"} onSelect={() => setScope("open")}>
              {t("hours.scopeOpen")}
            </FilterItem>
            <FilterItem active={scope === "delayed"} onSelect={() => setScope("delayed")}>
              {t("hours.scopeDelayed")}
            </FilterItem>
            <FilterItem active={scope === "all"} onSelect={() => setScope("all")}>
              {t("hours.scopeAll")}
            </FilterItem>
          </FilterMenu>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {kpis.map((item) => (
          <div key={item.label} className="rounded-lg border border-cu-border bg-cu-panel px-3 py-2">
            <div className="text-[11px] text-cu-text-tertiary">{item.label}</div>
            <div className="mt-0.5 text-[15px] font-semibold tabular-nums text-cu-text">{item.value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <LoadChart people={view.people} weekCapMinutes={data.weekCapMinutes} />
        <DelayChart people={view.people} />
      </div>

      <PersonTable
        people={view.people}
        items={filteredItems}
        weekCapMinutes={data.weekCapMinutes}
        expanded={expanded}
        onToggle={(id) => setExpanded((cur) => (cur === id ? null : id))}
      />
      <DelayTable delays={view.delays} />
      <ProductTable products={view.products} />
    </div>
  );
}

function LoadChart({ people, weekCapMinutes }: { people: HoursPerson[]; weekCapMinutes: number }) {
  const t = useT();
  const rows = people.filter((p) => p.openCount > 0 || p.dueSoonEstimateMinutes > 0);
  return (
    <section className="rounded-lg border border-cu-border p-3">
      <h2 className="text-[13px] font-semibold text-cu-text">{t("hours.loadChart")}</h2>
      <p className="mt-0.5 mb-3 text-[11px] text-cu-text-tertiary">{t("hours.loadHint")}</p>
      {rows.length === 0 ? (
        <p className="text-[12px] text-cu-text-tertiary">{t("hours.noTasks")}</p>
      ) : (
        <div className="space-y-2.5">
          {rows.map((p) => {
            const max = Math.max(weekCapMinutes, p.dueSoonEstimateMinutes, 1);
            const duePct = Math.min(100, (p.dueSoonEstimateMinutes / max) * 100);
            const capPct = Math.min(100, (weekCapMinutes / max) * 100);
            return (
              <div key={p.userId}>
                <div className="mb-1 flex items-center justify-between gap-2 text-[12px]">
                  <span className="truncate text-cu-text">{p.name}</span>
                  <span className="shrink-0 tabular-nums" style={{ color: LOAD_COLOR[p.load] }}>
                    {formatDuration(p.dueSoonEstimateMinutes * 60)} / {formatDuration(weekCapMinutes * 60)} ·{" "}
                    {t(`hours.load${p.load[0].toUpperCase()}${p.load.slice(1)}`)}
                  </span>
                </div>
                <div className="relative h-2.5 overflow-hidden rounded-full bg-cu-hover">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full opacity-30"
                    style={{ width: `${capPct}%`, backgroundColor: "#7b68ee" }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ width: `${duePct}%`, backgroundColor: LOAD_COLOR[p.load] }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function DelayChart({ people }: { people: HoursPerson[] }) {
  const t = useT();
  const rows = people.filter((p) => p.delayedCount > 0);
  const max = Math.max(1, ...rows.map((p) => p.delayedCount));
  return (
    <section className="rounded-lg border border-cu-border p-3">
      <h2 className="mb-3 text-[13px] font-semibold text-cu-text">{t("hours.delayChart")}</h2>
      {rows.length === 0 ? (
        <p className="text-[12px] text-cu-text-tertiary">{t("hours.noDelay")}</p>
      ) : (
        <div className="space-y-2.5">
          {rows.map((p) => (
            <div key={p.userId}>
              <div className="mb-1 flex items-center justify-between gap-2 text-[12px]">
                <span className="truncate text-cu-text">{p.name}</span>
                <span className="shrink-0 tabular-nums text-cu-urgent">{p.delayedCount}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-cu-hover">
                <div
                  className="h-full rounded-full bg-[#f50000]"
                  style={{ width: `${(p.delayedCount / max) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function PersonTable({
  people,
  items,
  weekCapMinutes,
  expanded,
  onToggle,
}: {
  people: HoursPerson[];
  items: HoursTaskItem[];
  weekCapMinutes: number;
  expanded: string | null;
  onToggle: (id: string) => void;
}) {
  const t = useT();
  if (people.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-cu-border px-3 py-6 text-center text-[13px] text-cu-text-tertiary">
        {t("hours.noTasks")}
      </p>
    );
  }
  return (
    <section>
      <h2 className="mb-1.5 text-[13px] font-semibold text-cu-text">{t("hours.byPerson")}</h2>
      <div className="overflow-hidden rounded-lg border border-cu-border">
        {people.map((p) => {
          const open = expanded === p.userId;
          const mine = items
            .filter((item) => item.assignees.some((a) => a.id === p.userId))
            .sort(
              (a, b) =>
                Number(b.open) - Number(a.open) ||
                Number(b.dueSoon) - Number(a.dueSoon) ||
                (a.dueDate ?? "\uffff").localeCompare(b.dueDate ?? "\uffff") ||
                a.name.localeCompare(b.name),
            );
          return (
            <div key={p.userId} className="border-b border-cu-border last:border-0">
              <button
                type="button"
                onClick={() => onToggle(p.userId)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-cu-hover"
              >
                <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-cu-text-tertiary transition-transform", !open && "-rotate-90")} />
                <Avatar user={p} size="sm" />
                <span className="min-w-0 flex-1 truncate text-[13px] text-cu-text">{p.name}</span>
                <span className="hidden text-[11px] text-cu-text-tertiary sm:inline">
                  {p.openCount} {t("hours.openCount")} · {p.productCount} {t("hours.products")}
                </span>
                <span className="hidden text-[12px] tabular-nums text-cu-text-secondary sm:inline">
                  {t("hours.weekLogged")} {formatDuration(p.weekLoggedSeconds)}
                </span>
                <span className="text-[12px] tabular-nums text-cu-text">
                  {t("hours.logged")} {formatDuration(p.loggedSeconds)}
                </span>
                <span className="text-[12px] tabular-nums text-cu-text">
                  {formatDuration(p.dueSoonEstimateMinutes * 60)}
                </span>
                <span
                  className="w-12 shrink-0 text-right text-[11px] font-medium"
                  style={{ color: LOAD_COLOR[p.load] }}
                >
                  {t(`hours.load${p.load[0].toUpperCase()}${p.load.slice(1)}`)}
                </span>
              </button>
              {open && (
                <div className="border-t border-cu-border/70 bg-cu-panel px-3 py-2">
                  <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-cu-text-secondary">
                    <span>
                      {t("hours.dueSoon")}: {formatDuration(p.dueSoonEstimateMinutes * 60)}
                    </span>
                    <span>
                      {t("hours.remaining")}: {formatDuration(p.remainingEstimateMinutes * 60)}
                    </span>
                    <span>
                      {t("hours.weekCap")}: {formatDuration(weekCapMinutes * 60)}
                    </span>
                    <span>
                      {t("hours.weekLogged")}: {formatDuration(p.weekLoggedSeconds)}
                    </span>
                    <span>
                      {t("hours.logged")}: {formatDuration(p.loggedSeconds)}
                    </span>
                  </div>
                  <AssignmentList items={mine} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function AssignmentList({ items }: { items: HoursTaskItem[] }) {
  const t = useT();
  const { dateLocale } = useI18n();
  const router = useRouter();
  if (items.length === 0) {
    return <p className="text-[12px] text-cu-text-tertiary">{t("hours.noTasks")}</p>;
  }
  const groups = new Map<string, { name: string; tasks: HoursTaskItem[] }>();
  for (const item of items) {
    const id = item.productId ?? "_none";
    const g = groups.get(id) ?? { name: item.productName ?? t("hours.unassigned"), tasks: [] };
    g.tasks.push(item);
    groups.set(id, g);
  }
  return (
    <div className="space-y-3">
      {[...groups.values()].map((group) => (
        <div key={group.name}>
          <p className="mb-1 text-[11px] font-medium text-cu-text-secondary">{group.name}</p>
          <div className="overflow-hidden rounded-md border border-cu-border">
            {group.tasks.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => router.push(`/l/${task.listId}?task=${task.id}`)}
                className="flex w-full items-center gap-2 border-b border-cu-border px-2 py-1.5 text-left last:border-0 hover:bg-cu-hover"
              >
                <StatusCircle status={{ color: task.status.color, type: task.status.type as StatusType }} size={14} />
                <span className={cn("min-w-0 flex-1 truncate text-[12px]", task.open ? "text-cu-text" : "text-cu-text-tertiary")}>
                  {task.name}
                </span>
                {task.moduleName && (
                  <span className="hidden max-w-[7rem] truncate text-[11px] text-cu-text-tertiary sm:inline">
                    {task.moduleName}
                  </span>
                )}
                <span className="w-12 shrink-0 text-right text-[11px] tabular-nums text-cu-text-secondary">
                  {task.timeEstimate ? formatDuration(task.timeEstimate * 60) : "—"}
                </span>
                {task.dueDate && (
                  <span
                    className={cn(
                      "w-14 shrink-0 text-right text-[11px]",
                      task.dueSoon ? "text-cu-urgent" : "text-cu-text-tertiary",
                    )}
                  >
                    {format(new Date(task.dueDate), "MMM d", { locale: dateLocale })}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function DelayTable({ delays }: { delays: HoursOverview["delays"] }) {
  const t = useT();
  const { dateLocale } = useI18n();
  const router = useRouter();

  return (
    <section>
      <h2 className="mb-1.5 text-[13px] font-semibold text-cu-text">{t("hours.delayList")}</h2>
      {delays.length === 0 ? (
        <p className="rounded-lg border border-dashed border-cu-border px-3 py-6 text-center text-[13px] text-cu-text-tertiary">
          {t("hours.noDelay")}
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-cu-border">
          {delays.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => router.push(`/l/${row.listId}?task=${row.id}`)}
              className="flex w-full items-center gap-2.5 border-b border-cu-border px-3 py-2 text-left last:border-0 hover:bg-cu-hover"
            >
              <StatusCircle status={{ color: row.status.color, type: row.status.type as StatusType }} size={15} />
              <span className="min-w-0 flex-1 truncate text-[13px] text-cu-text">{row.name}</span>
              {(row.productName || row.moduleName) && (
                <span className="hidden max-w-[10rem] shrink-0 truncate text-[12px] text-cu-text-tertiary sm:block">
                  {[row.productName, row.moduleName].filter(Boolean).join(" / ")}
                </span>
              )}
              <span className={cn("shrink-0 text-[11px]", row.open ? "text-cu-urgent" : "text-cu-text-tertiary")}>
                {row.open ? t("hours.open") : t("hours.delayedDone")}
              </span>
              {row.dueDate && (
                <span className="w-14 shrink-0 text-right text-[12px] text-cu-text-tertiary">
                  {format(new Date(row.dueDate), "MMM d", { locale: dateLocale })}
                </span>
              )}
              <span className="w-12 shrink-0 text-right text-[12px] font-medium tabular-nums text-cu-urgent">
                {t("hours.delayDays", { n: row.delayDays })}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function ProductTable({ products }: { products: HoursOverview["products"] }) {
  const t = useT();
  if (products.length === 0) return null;
  return (
    <section>
      <h2 className="mb-1.5 text-[13px] font-semibold text-cu-text">{t("hours.byProduct")}</h2>
      <div className="overflow-x-auto rounded-lg border border-cu-border">
        <table className="w-full min-w-[36rem] text-left text-[12px]">
          <thead>
            <tr className="text-cu-text-tertiary">
              <th className="px-3 py-2 font-medium">{t("hours.byProduct")}</th>
              <th className="px-2 py-2 text-right font-medium">{t("hours.openCount")}</th>
              <th className="px-2 py-2 text-right font-medium">{t("hours.remaining")}</th>
              <th className="px-2 py-2 text-right font-medium">{t("hours.logged")}</th>
              <th className="px-2 py-2 text-right font-medium">{t("hours.delayedCount")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("hours.currentlyOverdue")}</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-t border-cu-border/60">
                <td className="px-3 py-2 text-cu-text">{p.name || t("hours.unassigned")}</td>
                <td className="px-2 py-2 text-right tabular-nums">{p.openCount}</td>
                <td className="px-2 py-2 text-right tabular-nums">{formatDuration(p.remainingEstimateMinutes * 60)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{formatDuration(p.loggedSeconds)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{p.delayedCount}</td>
                <td className="px-3 py-2 text-right tabular-nums">{p.currentlyOverdue}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

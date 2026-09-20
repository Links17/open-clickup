import { StatusType, ViewType } from "@/lib/enums";

export const LIST_KINDS = ["PLANNING", "DEV", "TEST", "MARKET"] as const;
export type ListKind = (typeof LIST_KINDS)[number];

export const PLANNING_LIST_NAME = "产品规划";
export const LEGACY_PLANNING_LIST_NAME = "产品规划和预研";
export const DEV_LIST_NAME = "研发过程";
export const TEST_LIST_NAME = "产品测试和交付";
export const MARKET_LIST_NAME = "市场运营";

export const EFFORT_LIST_KINDS: readonly ListKind[] = ["DEV", "TEST"];

export function isEffortListKind(kind: string | null | undefined): boolean {
  return kind === "DEV" || kind === "TEST";
}

export function isPlanningListKind(kind: string | null | undefined): boolean {
  return kind === "PLANNING";
}

export const LIST_KIND_META: Record<ListKind, { defaultName: string; color: string }> = {
  PLANNING: { defaultName: PLANNING_LIST_NAME, color: "#87909e" },
  DEV: { defaultName: DEV_LIST_NAME, color: "#5b9fff" },
  TEST: { defaultName: TEST_LIST_NAME, color: "#a875ff" },
  MARKET: { defaultName: MARKET_LIST_NAME, color: "#ff7800" },
};

export function defaultNameForKind(kind: ListKind): string {
  return LIST_KIND_META[kind].defaultName;
}

export function kindFromListName(name: string): ListKind {
  if (name === PLANNING_LIST_NAME || name === LEGACY_PLANNING_LIST_NAME) return "PLANNING";
  if (name === TEST_LIST_NAME) return "TEST";
  if (name === MARKET_LIST_NAME) return "MARKET";
  return "DEV";
}

export const PLANNING_STATUSES = [
  { name: "规划中", color: "#87909e", type: StatusType.NOT_STARTED },
  { name: "进行中", color: "#5b9fff", type: StatusType.ACTIVE },
  { name: "已完成", color: "#6bc950", type: StatusType.DONE },
  { name: "已取消", color: "#f50000", type: StatusType.CLOSED },
] as const;

export const TEST_STATUSES = [
  { name: "待测试", color: "#87909e", type: StatusType.NOT_STARTED },
  { name: "测试中", color: "#5b9fff", type: StatusType.ACTIVE },
  { name: "已通过", color: "#6bc950", type: StatusType.DONE },
  { name: "已打回", color: "#ff7800", type: StatusType.ACTIVE },
  { name: "已停滞", color: "#ff7800", type: StatusType.CLOSED },
  { name: "已取消", color: "#f50000", type: StatusType.CLOSED },
] as const;

export const DEV_STATUSES = [
  { name: "规划中", color: "#87909e", type: StatusType.NOT_STARTED },
  { name: "待开始", color: "#87909e", type: StatusType.NOT_STARTED },
  { name: "进行中", color: "#5b9fff", type: StatusType.ACTIVE },
  { name: "已提测", color: "#a875ff", type: StatusType.ACTIVE },
  { name: "已完成", color: "#6bc950", type: StatusType.DONE },
  { name: "已停滞", color: "#ff7800", type: StatusType.CLOSED },
  { name: "已取消", color: "#f50000", type: StatusType.CLOSED },
] as const;

export function statusesForKind(kind: ListKind) {
  if (kind === "PLANNING") return [...PLANNING_STATUSES];
  if (kind === "TEST") return [...TEST_STATUSES];
  return [...DEV_STATUSES];
}

const TASK_VIEWS = [
  { name: "List", type: ViewType.LIST },
  { name: "Board", type: ViewType.BOARD },
  { name: "Calendar", type: ViewType.CALENDAR },
  { name: "Gantt", type: ViewType.GANTT },
  { name: "Table", type: ViewType.TABLE },
] as const;

/** 产品规划 is a document page, not a multi-view task list. */
export function viewsForKind(kind: ListKind): { name: string; type: ViewType }[] {
  if (kind === "PLANNING") return [{ name: "List", type: ViewType.LIST }];
  return TASK_VIEWS.map((v) => ({ ...v }));
}

/** Map a Base/CSG-PM 进展 value onto the list's status names. */
export function mapImportedStatus(kind: ListKind, statusName: string): string {
  const raw = statusName.trim();
  if (kind === "PLANNING") {
    if (raw === "已完成") return "已完成";
    if (raw === "已取消" || raw === "已停滞") return "已取消";
    if (raw === "进行中" || raw === "已提测") return "进行中";
    return "规划中";
  }
  if (kind === "TEST") {
    if (raw === "已完成" || raw === "已通过") return "已通过";
    if (raw === "已打回") return "已打回";
    if (raw === "已取消") return "已取消";
    if (raw === "已停滞") return "已停滞";
    if (raw === "进行中" || raw === "已提测" || raw === "测试中") return "测试中";
    return "待测试";
  }
  return raw || "规划中";
}

export type BillingModuleNode = {
  name: string;
  children?: readonly BillingModuleNode[];
};

export type BillingModuleFlatNode = {
  name: string;
  path: string[];
  depth: number;
};

export type BillingTaskHint = {
  name: string;
  listKind?: string | null;
  listFolder?: string | null;
};

/** 计量中心: 客户端 / 功能 / 依赖 */
export const BILLING_MODULE_TREE = [
  {
    name: "客户端",
    children: [{ name: "运营后台" }, { name: "Partner 测试台" }],
  },
  {
    name: "功能",
    children: [
      { name: "平台与客户" },
      {
        name: "计量器与费率",
        children: [{ name: "积分计费" }, { name: "ASR 计费" }, { name: "GPU 计费" }],
      },
      {
        name: "权益与套餐",
        children: [{ name: "套餐订阅" }, { name: "积分 Grant" }, { name: "活动权益" }],
      },
      { name: "商品与报价" },
      {
        name: "计量网关",
        children: [{ name: "预授权" }, { name: "结算" }],
      },
      {
        name: "订单与履约",
        children: [{ name: "支付订单" }, { name: "退款" }, { name: "履约" }],
      },
      { name: "对账" },
      { name: "业务接入 Skill" },
    ],
  },
  {
    name: "依赖",
    children: [{ name: "OpenMeter" }, { name: "支付中心" }, { name: "LLM Gateway" }],
  },
] as const satisfies readonly BillingModuleNode[];

export function flattenBillingModuleTree(
  tree: readonly BillingModuleNode[] = BILLING_MODULE_TREE,
  prefix: string[] = [],
): BillingModuleFlatNode[] {
  const out: BillingModuleFlatNode[] = [];
  for (const node of tree) {
    const path = [...prefix, node.name];
    out.push({ name: node.name, path, depth: path.length - 1 });
    if (node.children?.length) out.push(...flattenBillingModuleTree(node.children, path));
  }
  return out;
}

type ClassifyRule = {
  path: string[];
  test: (normalized: string) => boolean;
};

const RULES: ClassifyRule[] = [
  { path: ["功能", "计量器与费率", "ASR 计费"], test: (n) => /asr/.test(n) },
  { path: ["功能", "计量器与费率", "GPU 计费"], test: (n) => /gpu/.test(n) },
  { path: ["功能", "权益与套餐", "套餐订阅"], test: (n) => /套餐|订阅/.test(n) },
  { path: ["功能", "计量器与费率", "积分计费"], test: (n) => /积分/.test(n) },
  { path: ["功能", "业务接入 Skill"], test: (n) => /skill/.test(n) },
  { path: ["依赖", "LLM Gateway"], test: (n) => /new-api|llm\s*gateway/.test(n) },
  { path: ["依赖", "OpenMeter"], test: (n) => /openmeter/.test(n) },
  { path: ["依赖", "支付中心"], test: (n) => /支付中心|sensecraft-pay/.test(n) },
];

const FOLDER_RULES: ClassifyRule[] = [
  { path: ["功能", "计量器与费率"], test: (n) => /积分|asr|gpu|计费/.test(n) },
  { path: ["功能", "权益与套餐", "套餐订阅"], test: (n) => /套餐订阅/.test(n) },
];

function isGenericBillingChore(normalized: string) {
  return /^bug\s*修复/.test(normalized);
}

export function classifyBillingTask(task: BillingTaskHint): string[] | null {
  const normalized = task.name.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;
  if (!isGenericBillingChore(normalized)) {
    const hit = RULES.find((rule) => rule.test(normalized))?.path;
    if (hit) return hit;
  }
  const folder = (task.listFolder ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!folder) return null;
  return FOLDER_RULES.find((rule) => rule.test(folder))?.path ?? null;
}

export type PayModuleNode = {
  name: string;
  children?: readonly PayModuleNode[];
};

export type PayModuleFlatNode = {
  name: string;
  path: string[];
  depth: number;
};

export type PayTaskHint = {
  name: string;
  listKind?: string | null;
  listFolder?: string | null;
};

/** 支付中心: 客户端 / 功能 */
export const PAY_MODULE_TREE = [
  {
    name: "客户端",
    children: [{ name: "Web" }],
  },
  {
    name: "功能",
    children: [
      {
        name: "业务订单",
        children: [{ name: "预下单" }, { name: "查单与关单" }],
      },
      {
        name: "支付渠道",
        children: [
          { name: "微信" },
          { name: "PayPal" },
          {
            name: "Braintree",
            children: [{ name: "Apple Pay" }, { name: "安卓 Pay" }, { name: "PayPal 付款方式" }],
          },
          { name: "App Store Pay" },
        ],
      },
      { name: "支付结果同步" },
      { name: "Webhook 与出站" },
      {
        name: "订阅与扣费",
        children: [{ name: "按月订阅" }, { name: "按年订阅" }, { name: "套餐升级" }],
      },
      {
        name: "发票",
        children: [{ name: "国内发票" }, { name: "海外发票" }],
      },
      { name: "K3 对接" },
      { name: "业务接入 Skill" },
    ],
  },
] as const satisfies readonly PayModuleNode[];

export function flattenPayModuleTree(
  tree: readonly PayModuleNode[] = PAY_MODULE_TREE,
  prefix: string[] = [],
): PayModuleFlatNode[] {
  const out: PayModuleFlatNode[] = [];
  for (const node of tree) {
    const path = [...prefix, node.name];
    out.push({ name: node.name, path, depth: path.length - 1 });
    if (node.children?.length) out.push(...flattenPayModuleTree(node.children, path));
  }
  return out;
}

type ClassifyRule = {
  path: string[];
  test: (normalized: string) => boolean;
};

const RULES: ClassifyRule[] = [
  { path: ["功能", "支付渠道", "App Store Pay"], test: (n) => /app\s*store/.test(n) },
  {
    path: ["功能", "支付渠道", "Braintree", "Apple Pay"],
    test: (n) => /apple\s*pay/.test(n),
  },
  {
    path: ["功能", "支付渠道", "Braintree", "安卓 Pay"],
    test: (n) => /安卓\s*pay|android\s*pay/.test(n),
  },
  {
    path: ["功能", "支付渠道", "Braintree", "PayPal 付款方式"],
    test: (n) => /braintree/.test(n) && /paypal/.test(n),
  },
  { path: ["功能", "支付渠道", "PayPal"], test: (n) => /paypal/.test(n) },
  { path: ["功能", "支付渠道", "微信"], test: (n) => /微信/.test(n) },
  { path: ["功能", "支付渠道", "Braintree"], test: (n) => /braintree/.test(n) },
  { path: ["功能", "订阅与扣费", "套餐升级"], test: (n) => /升级|补差/.test(n) },
  { path: ["功能", "订阅与扣费", "按年订阅"], test: (n) => /按年/.test(n) },
  { path: ["功能", "订阅与扣费", "按月订阅"], test: (n) => /按月/.test(n) },
  { path: ["功能", "发票", "海外发票"], test: (n) => /海外发票/.test(n) },
  { path: ["功能", "发票", "国内发票"], test: (n) => /国内发票|开票|发票/.test(n) },
  { path: ["功能", "业务接入 Skill"], test: (n) => /skill/.test(n) },
  { path: ["功能", "K3 对接"], test: (n) => /k3/.test(n) },
  { path: ["功能", "支付结果同步"], test: (n) => /sync-paid|查单/.test(n) },
  { path: ["功能", "Webhook 与出站"], test: (n) => /webhook|出站/.test(n) },
  { path: ["功能", "业务订单", "预下单"], test: (n) => /预下单|check-out|checkout/.test(n) },
  { path: ["功能", "业务订单", "查单与关单"], test: (n) => /关单/.test(n) },
];

const FOLDER_RULES: ClassifyRule[] = [
  { path: ["功能", "发票", "国内发票"], test: (n) => /国内发票/.test(n) },
  { path: ["功能", "发票"], test: (n) => /发票/.test(n) },
  { path: ["功能", "支付渠道", "PayPal"], test: (n) => /paypal/.test(n) },
  { path: ["功能", "支付渠道", "App Store Pay"], test: (n) => /app\s*store/.test(n) },
  { path: ["功能", "支付渠道", "Braintree"], test: (n) => /braintree|安卓|ios/.test(n) },
  { path: ["功能", "订阅与扣费"], test: (n) => /订阅扣费/.test(n) },
  { path: ["功能", "业务接入 Skill"], test: (n) => /skill|统一支付/.test(n) },
];

function isGenericPayChore(normalized: string) {
  return /^bug\s*修复|bug修复/.test(normalized) && !/paypal|k3|发票|订阅/.test(normalized);
}

export function classifyPayTask(task: PayTaskHint): string[] | null {
  const normalized = task.name.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;
  if (!isGenericPayChore(normalized)) {
    const hit = RULES.find((rule) => rule.test(normalized))?.path;
    if (hit) return hit;
  }
  const folder = (task.listFolder ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!folder) return null;
  return FOLDER_RULES.find((rule) => rule.test(folder))?.path ?? null;
}

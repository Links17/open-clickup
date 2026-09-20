export type HmiModuleNode = {
  name: string;
  children?: readonly HmiModuleNode[];
};

export type HmiModuleFlatNode = {
  name: string;
  path: string[];
  depth: number;
};

export type HmiTaskHint = {
  name: string;
  listKind?: string | null;
  listFolder?: string | null;
};

/** HMI product: 客户端 / 功能 / Agent / 基建. Snapshot of the hand-edited live tree. */
export const HMI_MODULE_TREE = [
  {
    name: "客户端",
    children: [{ name: "Web" }, { name: "App(Seeedash)" }],
  },
  {
    name: "功能",
    children: [
      {
        name: "画布与页面",
        children: [{ name: "画布编辑" }, { name: "图片导入" }],
      },
      { name: "相册模式" },
      {
        name: "内置设备 App",
        children: [
          { name: "Note" },
          { name: "Todo" },
          { name: "Clock" },
          { name: "Weather" },
          { name: "Album" },
        ],
      },
      {
        name: "设备管理",
        children: [{ name: "配网与绑定" }, { name: "刷新与时区" }],
      },
      {
        name: "模拟器",
        children: [{ name: "Sticky 模拟器Demo" }],
      },
      {
        name: "运营支持",
        children: [
          { name: "固件应用广场" },
          {
            name: "模版市场",
            children: [{ name: "点赞" }, { name: "浏览" }, { name: "apply" }],
          },
          {
            name: "社交",
            children: [{ name: "关注" }],
          },
          { name: "设备分享" },
        ],
      },
    ],
  },
  {
    name: "Agent",
    children: [
      { name: "AI 布局" },
      { name: "AI 出图" },
      { name: "Skills" },
      {
        name: "语音",
        children: [{ name: "多语言支持" }],
      },
      { name: "MCP" },
    ],
  },
  {
    name: "基建",
    children: [
      {
        name: "硬件与设备",
        children: [{ name: "reTerminal Sticky" }, { name: "reTerminal 系列" }],
      },
      { name: "sensecraft用户体系" },
      {
        name: "渲染服务",
        children: [{ name: "kovna" }, { name: "playwright" }],
      },
      { name: "固件 OTA" },
      {
        name: "LLM",
        children: [{ name: "Dify" }],
      },
    ],
  },
] as const satisfies readonly HmiModuleNode[];

export function flattenHmiModuleTree(
  tree: readonly HmiModuleNode[] = HMI_MODULE_TREE,
  prefix: string[] = [],
): HmiModuleFlatNode[] {
  const out: HmiModuleFlatNode[] = [];
  for (const node of tree) {
    const path = [...prefix, node.name];
    out.push({ name: node.name, path, depth: path.length - 1 });
    if (node.children?.length) {
      out.push(...flattenHmiModuleTree(node.children, path));
    }
  }
  return out;
}

type ClassifyRule = {
  path: string[];
  test: (normalized: string) => boolean;
};

const RULES: ClassifyRule[] = [
  {
    path: ["功能", "模拟器", "Sticky 模拟器Demo"],
    test: (n) => /sticky/.test(n) && /模拟器/.test(n),
  },
  { path: ["功能", "模拟器"], test: (n) => /模拟器/.test(n) },
  { path: ["功能", "画布与页面", "图片导入"], test: (n) => /图片导入/.test(n) },
  { path: ["功能", "画布与页面", "画布编辑"], test: (n) => /画布编辑/.test(n) },
  { path: ["Agent", "Skills"], test: (n) => /skills?|技能/.test(n) },
  { path: ["基建", "LLM", "Dify"], test: (n) => /dify/.test(n) },
  { path: ["基建", "sensecraft用户体系"], test: (n) => /用户中心|用户体系/.test(n) },
  { path: ["基建", "固件 OTA"], test: (n) => /ota|固件版本/.test(n) },
  { path: ["功能", "运营支持", "设备分享"], test: (n) => /分享|共享/.test(n) },
  { path: ["功能", "设备管理", "配网与绑定"], test: (n) => /绑定|配网|开机/.test(n) },
  { path: ["功能", "运营支持", "固件应用广场"], test: (n) => /app\s*store|应用广场/.test(n) },
  {
    path: ["功能", "内置设备 App"],
    test: (n) => /todo/.test(n) && /weather|clock|photo/.test(n),
  },
  {
    path: ["功能", "内置设备 App", "Todo"],
    test: (n) => /todo|ai\s*任务识别|字段提取/.test(n),
  },
  { path: ["功能", "内置设备 App", "Note"], test: (n) => /便签|\bnote\b/.test(n) },
  { path: ["Agent", "语音"], test: (n) => /语音/.test(n) },
  { path: ["客户端", "App(Seeedash)"], test: (n) => /ui定稿|seeedash/.test(n) },
];

export function classifyHmiTask(task: HmiTaskHint): string[] | null {
  const normalized = task.name.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;
  const folder = (task.listFolder ?? "").toLowerCase();
  if (/^(bug\s*修复|优化)$/.test(normalized)) {
    if (/设备分享|共享/.test(folder)) return ["功能", "运营支持", "设备分享"];
    if (/ota/.test(folder)) return ["基建", "固件 OTA"];
    return null;
  }
  return RULES.find((rule) => rule.test(normalized))?.path ?? null;
}

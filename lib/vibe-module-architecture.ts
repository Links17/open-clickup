export type VibeModuleNode = {
  name: string;
  children?: readonly VibeModuleNode[];
};

export type VibeModuleFlatNode = {
  name: string;
  path: string[];
  depth: number;
};

export type VibeTaskHint = {
  name: string;
  listKind?: string | null;
};

/** Agent product: 客户端 / 功能 / Agent / 基建. Snapshot of the hand-edited live tree. */
export const VIBE_MODULE_TREE = [
  {
    name: "客户端",
    children: [{ name: "Web" }, { name: "落地页" }],
  },
  {
    name: "功能",
    children: [
      {
        name: "固件交付",
        children: [
          { name: "云端编译" },
          { name: "浏览器烧录" },
          { name: "串口调试" },
          { name: "源码交付" },
        ],
      },
      {
        name: "模拟器",
        children: [{ name: "WIo 模拟器" }, { name: "Sticky 模拟器" }],
      },
      {
        name: "课程与学校",
        children: [{ name: "课堂码" }, { name: "学校席位" }],
      },
      {
        name: "生态拓展",
        children: [{ name: "SenseCraft AI 应用广场打通" }, { name: "SaaS 连接器" }],
      },
      {
        name: "运营与反馈",
        children: [{ name: "Zoho工单" }, { name: "公告" }],
      },
      { name: "语音输入" },
    ],
  },
  {
    name: "Agent",
    children: [
      { name: "计划模式" },
      { name: "Skills" },
      { name: "MCP" },
      { name: "联网检索" },
      { name: "委派" },
      { name: "记忆" },
      { name: "沙箱" },
      { name: "视觉" },
      { name: "产物展示" },
      { name: "澄清" },
    ],
  },
  {
    name: "基建",
    children: [
      {
        name: "硬件与设备",
        children: [
          { name: "Wio Terminal" },
          { name: "XIAO ESP32-S3" },
          { name: "Grove Beginner Kit" },
          { name: "reTerminal Sticky" },
          { name: "Wio Tracker Pro" },
          { name: "reCamera 1代" },
          { name: "reCamera pro" },
        ],
      },
      {
        name: "sensecraft用户体系",
        children: [
          { name: "Github" },
          { name: "Google" },
          { name: "Bazaar" },
          { name: "Email" },
          { name: "Apple" },
        ],
      },
      {
        name: "支付",
        children: [{ name: "微信" }, { name: "Braintree 信用卡" }, { name: "PayPal" }],
      },
      {
        name: "计费",
        children: [{ name: "套餐订阅" }, { name: "额外用量购买" }],
      },
      {
        name: "LLM API 网关",
        children: [{ name: "DeepSeek v4 flash" }, { name: "DeepSeek v4 p ro" }],
      },
    ],
  },
] as const satisfies readonly VibeModuleNode[];

export function flattenVibeModuleTree(
  tree: readonly VibeModuleNode[] = VIBE_MODULE_TREE,
  prefix: string[] = [],
): VibeModuleFlatNode[] {
  const out: VibeModuleFlatNode[] = [];
  for (const node of tree) {
    const path = [...prefix, node.name];
    out.push({ name: node.name, path, depth: path.length - 1 });
    if (node.children?.length) {
      out.push(...flattenVibeModuleTree(node.children, path));
    }
  }
  return out;
}

type ClassifyRule = {
  path: string[];
  test: (normalized: string) => boolean;
};

const RULES: ClassifyRule[] = [
  { path: ["功能", "语音输入"], test: (n) => /语音输入/.test(n) },
  { path: ["功能", "模拟器", "Sticky 模拟器"], test: (n) => /sticky/.test(n) && /模拟器/.test(n) },
  { path: ["功能", "模拟器", "WIo 模拟器"], test: (n) => /wio/.test(n) && /模拟器/.test(n) },
  { path: ["功能", "模拟器"], test: (n) => /模拟器/.test(n) },
  {
    path: ["基建", "硬件与设备", "reTerminal Sticky"],
    test: (n) => /sticky|智能家居|\bha\b|电子书/.test(n),
  },
  {
    path: ["功能", "生态拓展", "SenseCraft AI 应用广场打通"],
    test: (n) => /应用广场/.test(n),
  },
  { path: ["功能", "生态拓展", "SaaS 连接器"], test: (n) => /saas|连接器/.test(n) },
  { path: ["功能", "课程与学校", "课堂码"], test: (n) => /课堂码/.test(n) },
  { path: ["功能", "课程与学校", "学校席位"], test: (n) => /学校席位|学校管理/.test(n) },
  { path: ["功能", "课程与学校"], test: (n) => /课程|学校|课堂/.test(n) },
  {
    path: ["功能", "固件交付", "浏览器烧录"],
    test: (n) => /烧录|web\s*serial|flash-ui/.test(n),
  },
  {
    path: ["功能", "固件交付", "串口调试"],
    test: (n) => /串口|serial-debug/.test(n),
  },
  { path: ["功能", "固件交付", "源码交付"], test: (n) => /源码交付|源码/.test(n) },
  { path: ["Agent", "沙箱"], test: (n) => /sandbox|沙箱/.test(n) },
  {
    path: ["功能", "固件交付", "云端编译"],
    test: (n) => /编译|arduino-cli/.test(n),
  },
  { path: ["功能", "固件交付"], test: (n) => /固件|产物/.test(n) },
  { path: ["基建", "硬件与设备", "Wio Tracker Pro"], test: (n) => /wio\s*tracker/.test(n) },
  { path: ["基建", "硬件与设备", "Wio Terminal"], test: (n) => /wio\s*terminal/.test(n) },
  {
    path: ["基建", "硬件与设备", "reCamera pro"],
    test: (n) => /recamera\s*pro/.test(n),
  },
  { path: ["基建", "硬件与设备", "reCamera 1代"], test: (n) => /recamera/.test(n) },
  {
    path: ["基建", "硬件与设备", "XIAO ESP32-S3"],
    test: (n) => /xiao|esp32/.test(n),
  },
  {
    path: ["基建", "硬件与设备", "Grove Beginner Kit"],
    test: (n) => /grove|beginner/.test(n),
  },
  { path: ["基建", "硬件与设备"], test: (n) => /硬件|传感器|开发板/.test(n) },
  {
    path: ["基建", "LLM API 网关", "DeepSeek v4 flash"],
    test: (n) => /deepseek.*flash|v4\s*flash|缓存命中/.test(n),
  },
  {
    path: ["基建", "LLM API 网关", "DeepSeek v4 p ro"],
    test: (n) => /deepseek.*pro|v4\s*p\s*ro/.test(n),
  },
  {
    path: ["基建", "LLM API 网关"],
    test: (n) => /deepseek|模型切换|llm\s*api|llm\s*网关|new-api/.test(n),
  },
  { path: ["Agent", "计划模式"], test: (n) => /计划模式|plan\s*mode|write_todos|待办清单/.test(n) },
  { path: ["Agent", "Skills"], test: (n) => /skills?|技能/.test(n) && !/mcp/.test(n) },
  { path: ["Agent", "MCP"], test: (n) => /mcp/.test(n) },
  {
    path: ["Agent", "联网检索"],
    test: (n) => /联网|web_search|web_fetch|网页检索|tavily|jina|firecrawl/.test(n),
  },
  {
    path: ["Agent", "委派"],
    test: (n) => /委派|子\s*agent|subagent|task\s*tool/.test(n),
  },
  { path: ["Agent", "记忆"], test: (n) => /记忆|长期\s*facts?/.test(n) },
  { path: ["Agent", "视觉"], test: (n) => /视觉|view_image|看图/.test(n) },
  { path: ["Agent", "产物展示"], test: (n) => /产物展示|present_file|交付物/.test(n) },
  { path: ["Agent", "澄清"], test: (n) => /澄清|clarification|追问用户/.test(n) },
  { path: ["Agent"], test: (n) => /agent|闪速|思考模式|ultra|对话模式/.test(n) },
  { path: ["基建", "支付", "PayPal"], test: (n) => /paypal/.test(n) },
  { path: ["基建", "支付", "微信"], test: (n) => /微信/.test(n) },
  { path: ["基建", "支付", "Braintree 信用卡"], test: (n) => /braintree|信用卡/.test(n) },
  { path: ["基建", "支付"], test: (n) => /支付/.test(n) && !/套餐|订阅|兑换|积分/.test(n) },
  { path: ["基建", "计费"], test: (n) => /统一计费|token\s*消耗/.test(n) },
  {
    path: ["基建", "计费", "额外用量购买"],
    test: (n) => /用量|账单/.test(n) && !/定价页|落地页|landing/.test(n),
  },
  {
    path: ["基建", "计费", "套餐订阅"],
    test: (n) => /兑换|套餐|自动续费|订阅|积分/.test(n) && !/定价页|落地页|landing/.test(n),
  },
  { path: ["基建", "sensecraft用户体系", "Github"], test: (n) => /github/.test(n) },
  { path: ["基建", "sensecraft用户体系", "Google"], test: (n) => /google/.test(n) },
  { path: ["基建", "sensecraft用户体系", "Bazaar"], test: (n) => /bazaar/.test(n) },
  { path: ["基建", "sensecraft用户体系", "Apple"], test: (n) => /apple/.test(n) },
  { path: ["基建", "sensecraft用户体系", "Email"], test: (n) => /email|邮箱/.test(n) },
  { path: ["基建", "sensecraft用户体系"], test: (n) => /用户体系|用户中心/.test(n) },
  {
    path: ["客户端", "落地页"],
    test: (n) => /落地页|landing|定价页|pricing|seo|wiki|博客|帮助文章/.test(n),
  },
  {
    path: ["客户端", "Web"],
    test: (n) => /浏览器|首页完成|edge\/360|新对话|首屏|附件/.test(n),
  },
  { path: ["功能", "运营与反馈", "Zoho工单"], test: (n) => /工单|zoho/.test(n) },
  { path: ["功能", "运营与反馈", "公告"], test: (n) => /公告/.test(n) },
  {
    path: ["功能", "运营与反馈"],
    test: (n) => /反馈|埋点|看板|多语言|uiux|ui\/?ux|隐私协议|使用条款/.test(n),
  },
];

export function classifyVibeTask(task: VibeTaskHint): string[] | null {
  const normalized = task.name.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;
  if (/^bug\s*修复|^测试$|上线/.test(normalized) && !/定价页/.test(normalized)) return null;
  return RULES.find((rule) => rule.test(normalized))?.path ?? null;
}

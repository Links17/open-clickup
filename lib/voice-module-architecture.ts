export type VoiceModuleNode = {
  name: string;
  children?: readonly VoiceModuleNode[];
};

export type VoiceModuleFlatNode = {
  name: string;
  path: string[];
  depth: number;
};

export type VoiceTaskHint = {
  name: string;
  listKind?: string | null;
  listFolder?: string | null;
};

/** SenseCraft Voice: 客户端 / 功能 / Agent / 基建 */
export const VOICE_MODULE_TREE = [
  {
    name: "客户端",
    children: [{ name: "App" }],
  },
  {
    name: "功能",
    children: [
      { name: "设备管理" },
      { name: "录音管理" },
      {
        name: "订阅与商业化",
        children: [
          { name: "App Store 订阅" },
          { name: "Google Play 订阅" },
          { name: "微信订阅" },
          { name: "套餐与权益" },
          { name: "订单与异常" },
        ],
      },
      { name: "用户反馈" },
    ],
  },
  {
    name: "Agent",
    children: [{ name: "语音转写" }, { name: "智能总结" }],
  },
  {
    name: "基建",
    children: [
      {
        name: "硬件与设备",
        children: [{ name: "ReSpeaker" }],
      },
      { name: "固件 OTA" },
      { name: "Flutter SDK" },
      { name: "计费" },
    ],
  },
] as const satisfies readonly VoiceModuleNode[];

export function flattenVoiceModuleTree(
  tree: readonly VoiceModuleNode[] = VOICE_MODULE_TREE,
  prefix: string[] = [],
): VoiceModuleFlatNode[] {
  const out: VoiceModuleFlatNode[] = [];
  for (const node of tree) {
    const path = [...prefix, node.name];
    out.push({ name: node.name, path, depth: path.length - 1 });
    if (node.children?.length) out.push(...flattenVoiceModuleTree(node.children, path));
  }
  return out;
}

type ClassifyRule = {
  path: string[];
  test: (normalized: string) => boolean;
};

const RULES: ClassifyRule[] = [
  { path: ["功能", "订阅与商业化", "App Store 订阅"], test: (n) => /app\s*store/.test(n) },
  { path: ["功能", "订阅与商业化", "Google Play 订阅"], test: (n) => /google\s*play/.test(n) },
  { path: ["功能", "订阅与商业化", "微信订阅"], test: (n) => /微信/.test(n) },
  { path: ["功能", "订阅与商业化", "订单与异常"], test: (n) => /订单/.test(n) },
  { path: ["功能", "订阅与商业化", "套餐与权益"], test: (n) => /asr\s*\+|权益|套餐/.test(n) },
  { path: ["功能", "订阅与商业化"], test: (n) => /订阅|付款|商业化/.test(n) },
  { path: ["基建", "计费"], test: (n) => /计费|计量/.test(n) },
  { path: ["基建", "Flutter SDK"], test: (n) => /flutter\s*sdk|sdk/.test(n) },
  { path: ["基建", "固件 OTA"], test: (n) => /ota|固件/.test(n) },
  { path: ["功能", "用户反馈"], test: (n) => /用户反馈|反馈/.test(n) },
  { path: ["Agent", "智能总结"], test: (n) => /总结/.test(n) && !/转写/.test(n) },
  { path: ["Agent", "语音转写"], test: (n) => /转写|asr/.test(n) && !/总结/.test(n) },
  { path: ["Agent"], test: (n) => /转写|总结|asr|llm/.test(n) },
  { path: ["功能", "录音管理"], test: (n) => /录音|回收站|播放/.test(n) },
  { path: ["功能", "设备管理"], test: (n) => /设备|ble|边录|续传/.test(n) },
  { path: ["基建", "硬件与设备", "ReSpeaker"], test: (n) => /respeaker/.test(n) },
];

const FOLDER_RULES: ClassifyRule[] = [
  { path: ["功能", "订阅与商业化"], test: (n) => /商业化|订阅/.test(n) },
  { path: ["Agent"], test: (n) => /asr|llm|转写|总结/.test(n) },
  { path: ["功能", "设备管理"], test: (n) => /基础功能|respeaker/.test(n) },
];

function isReleaseChore(normalized: string) {
  return /验收与发布|测试用例|质量用例|测试成本|测试主线|^一轮测试$|sensecraft respeaker 测试/.test(
    normalized,
  );
}

function isGenericChore(normalized: string) {
  return /^(bug\s*修复|优化)$/.test(normalized);
}

export function classifyVoiceTask(task: VoiceTaskHint): string[] | null {
  const normalized = task.name.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;
  if (isReleaseChore(normalized)) return null;
  if (!isGenericChore(normalized)) {
    const hit = RULES.find((rule) => rule.test(normalized))?.path;
    if (hit) return hit;
  }
  const folder = (task.listFolder ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!folder) return null;
  return FOLDER_RULES.find((rule) => rule.test(folder))?.path ?? null;
}

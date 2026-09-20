export type RoboticsModuleNode = {
  name: string;
  children?: readonly RoboticsModuleNode[];
};

export type RoboticsModuleFlatNode = {
  name: string;
  path: string[];
  depth: number;
};

export type RoboticsTaskHint = {
  name: string;
  listKind?: string | null;
};

export const ROBOTICS_MODULE_TREE = [
  {
    name: "客户端",
    children: [{ name: "Windows" }, { name: "macOS" }, { name: "Linux" }],
  },
  {
    name: "功能",
    children: [
      { name: "项目工作区" },
      {
        name: "设备接入与设置",
        children: [{ name: "设备识别" }, { name: "相机设置" }, { name: "机械臂校准" }],
      },
      { name: "数据采集与数据集" },
      { name: "模型训练" },
      { name: "模型推理" },
      { name: "远程遥操" },
      { name: "模型与产物管理" },
      { name: "账号、计费与平台通用能力" },
    ],
  },
  {
    name: "模型",
    children: [
      { name: "模仿学习策略", children: [{ name: "ACT" }] },
      {
        name: "VLA 模型",
        children: [
          { name: "π0.5" },
          { name: "NVIDIA GR00T N1.5" },
          { name: "NVIDIA GR00T N1.7" },
        ],
      },
      { name: "视觉感知", children: [{ name: "YOLO" }, { name: "OpenCV" }] },
      { name: "模型工具链", children: [{ name: "LeRobot" }, { name: "Hugging Face" }] },
    ],
  },
  {
    name: "算力",
    children: [
      { name: "本地工作站" },
      { name: "边缘算力", children: [{ name: "Jetson Thor" }, { name: "J4012" }] },
      { name: "云端 GPU" },
      { name: "训练节点接入与调度" },
    ],
  },
  {
    name: "基建",
    children: [
      { name: "设备驱动与适配", children: [{ name: "RS" }, { name: "SO-ARM" }] },
      { name: "网络通信" },
      { name: "数据与模型存储" },
    ],
  },
] as const satisfies readonly RoboticsModuleNode[];

export function flattenRoboticsModuleTree(
  tree: readonly RoboticsModuleNode[] = ROBOTICS_MODULE_TREE,
  prefix: string[] = [],
): RoboticsModuleFlatNode[] {
  const out: RoboticsModuleFlatNode[] = [];
  for (const node of tree) {
    const path = [...prefix, node.name];
    out.push({ name: node.name, path, depth: path.length - 1 });
    if (node.children?.length) {
      out.push(...flattenRoboticsModuleTree(node.children, path));
    }
  }
  return out;
}

type ClassifyRule = {
  path: string[];
  test: (normalized: string) => boolean;
};

const WORD = (value: string) => new RegExp(`(?:^|[^a-z0-9])${value}(?:[^a-z0-9]|$)`);

const PI05 = /π\s*0\.5|p(?:i)?\s*0\.5/;
const GROOT = /gr(?:00|oo)t/;
const SO_ARM = /so[\s-]*arm/;

const RULES: ClassifyRule[] = [
  { path: ["模型", "LLM", "Agent Skill"], test: (n) => /agent\s*skill/.test(n) },
  { path: ["模型", "VLA 模型"], test: (n) => GROOT.test(n) && PI05.test(n) },
  { path: ["模型", "VLA 模型", "π0.5"], test: (n) => PI05.test(n) },
  { path: ["模型", "VLA 模型", "NVIDIA GR00T N1.7"], test: (n) => /gr(?:00|oo)t\s*n?\s*1\.7/.test(n) },
  { path: ["模型", "VLA 模型", "NVIDIA GR00T N1.5"], test: (n) => /gr(?:00|oo)t\s*n?\s*1\.5/.test(n) },
  { path: ["模型", "VLA 模型"], test: (n) => GROOT.test(n) },
  { path: ["模型", "模仿学习策略", "ACT"], test: (n) => WORD("act").test(n) },
  { path: ["模型", "视觉感知"], test: (n) => /open\s*cv/.test(n) },
  { path: ["模型", "视觉感知", "YOLO"], test: (n) => WORD("yolo").test(n) },
  { path: ["模型", "模型工具链", "LeRobot"], test: (n) => /lerobot/.test(n) },
  { path: ["模型", "模型工具链", "Hugging Face"], test: (n) => /hugging\s*face/.test(n) },
  { path: ["基建", "GPU调度"], test: (n) => /gpu\s*agent|gpu调度|调度/.test(n) },
  { path: ["算力", "边缘算力", "Jetson Thor"], test: (n) => /jetson(?:\s*thor)?/.test(n) },
  { path: ["算力", "边缘算力", "J4012"], test: (n) => /j4012/.test(n) },
  { path: ["基建", "设备驱动与适配"], test: (n) => SO_ARM.test(n) && WORD("rs").test(n) },
  { path: ["基建", "设备驱动与适配", "SO-ARM"], test: (n) => SO_ARM.test(n) },
  { path: ["基建", "设备驱动与适配", "RS"], test: (n) => WORD("rs").test(n) },
  { path: ["基建", "数据基建", "webrct服务"], test: (n) => /webrtc|webrct/.test(n) },
  { path: ["基建", "数据基建"], test: (n) => /数据基建|存储|oss/.test(n) },
  { path: ["客户端", "Windows"], test: (n) => WORD("windows").test(n) },
  { path: ["客户端", "macOS"], test: (n) => /macos|mac os|\bosx\b/.test(n) },
  { path: ["客户端", "Linux"], test: (n) => WORD("linux").test(n) },
  { path: ["功能", "项目工作区"], test: (n) => /workspace|工作区/.test(n) },
  { path: ["功能", "设备接入与设置", "相机设置"], test: (n) => /相机|hid/.test(n) },
  { path: ["功能", "设备接入与设置", "机械臂校准"], test: (n) => /校准/.test(n) },
  { path: ["功能", "设备接入与设置", "设备识别"], test: (n) => /设备识别/.test(n) },
  { path: ["功能", "设备接入与设置"], test: (n) => /设备接入|设备设置|设备支持/.test(n) },
  { path: ["功能", "数据采集与数据集"], test: (n) => /采集|数据集/.test(n) },
  { path: ["功能", "远程遥操"], test: (n) => /遥操|teleop|远程操作|远程指令|leader|回放|多路画面/.test(n) },
  { path: ["基建", "支付"], test: (n) => /支付|账单/.test(n) },
  { path: ["基建", "计费"], test: (n) => /计费|消费/.test(n) },
  { path: ["基建", "sensecraft用户体系"], test: (n) => /用户中心|账号|账户|登录/.test(n) },
  { path: ["功能", "模型与产物管理"], test: (n) => /产物|模型管理/.test(n) },
  { path: ["算力", "本地工作站"], test: (n) => /本地工作站|本地/.test(n) },
  { path: ["算力", "云端 GPU"], test: (n) => /云端\s*gpu|云\s*gpu|autodl/.test(n) },
  { path: ["基建", "设备驱动与适配"], test: (n) => /驱动/.test(n) },
  { path: ["功能", "模型训练"], test: (n) => /训练/.test(n) },
  { path: ["功能", "模型推理"], test: (n) => /推理/.test(n) },
];

export function classifyRoboticsTask(task: RoboticsTaskHint): string[] | null {
  const normalized = task.name.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;
  return RULES.find((rule) => rule.test(normalized))?.path ?? null;
}

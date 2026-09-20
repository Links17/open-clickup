export type MeshmsgModuleNode = {
  name: string;
  children?: readonly MeshmsgModuleNode[];
};

export type MeshmsgModuleFlatNode = {
  name: string;
  path: string[];
  depth: number;
};

export type MeshmsgTaskHint = {
  name: string;
  listKind?: string | null;
  listFolder?: string | null;
};

/** MeshMSG: 客户端 / 功能 / 基建。无 Agent。 */
export const MESHMSG_MODULE_TREE = [
  {
    name: "客户端",
    children: [{ name: "App" }],
  },
  {
    name: "功能",
    children: [
      {
        name: "消息与频道",
        children: [
          { name: "云建频道" },
          { name: "面对面建群" },
          { name: "面对面分享" },
          { name: "语音与图片" },
        ],
      },
      {
        name: "节点",
        children: [{ name: "Clear NodeDB" }],
      },
      {
        name: "地图",
        children: [{ name: "离线缓存" }, { name: "自定义瓦片" }],
      },
      {
        name: "设备连接",
        children: [{ name: "扫描与识别" }, { name: "连接与配对" }, { name: "断线重连" }],
      },
      {
        name: "设备配置",
        children: [
          { name: "频点设置" },
          { name: "MQTT / Network / Channel" },
          { name: "托管模式" },
        ],
      },
    ],
  },
  {
    name: "基建",
    children: [
      {
        name: "协议",
        children: [{ name: "Meshtastic 公版" }, { name: "ShiftMesh" }, { name: "Meshtastic Core" }],
      },
      { name: "固件 OTA" },
    ],
  },
] as const satisfies readonly MeshmsgModuleNode[];

export function flattenMeshmsgModuleTree(
  tree: readonly MeshmsgModuleNode[] = MESHMSG_MODULE_TREE,
  prefix: string[] = [],
): MeshmsgModuleFlatNode[] {
  const out: MeshmsgModuleFlatNode[] = [];
  for (const node of tree) {
    const path = [...prefix, node.name];
    out.push({ name: node.name, path, depth: path.length - 1 });
    if (node.children?.length) out.push(...flattenMeshmsgModuleTree(node.children, path));
  }
  return out;
}

type ClassifyRule = {
  path: string[];
  test: (normalized: string) => boolean;
};

const RULES: ClassifyRule[] = [
  {
    path: ["功能", "设备配置", "MQTT / Network / Channel"],
    test: (n) => /mqtt|network\s*\/\s*channel|channel 配置/.test(n),
  },
  { path: ["功能", "节点", "Clear NodeDB"], test: (n) => /nodedb|删除连接过节点/.test(n) },
  { path: ["功能", "地图", "离线缓存"], test: (n) => /离线缓存/.test(n) },
  { path: ["功能", "地图", "自定义瓦片"], test: (n) => /自定义瓦片|缺地块/.test(n) },
  { path: ["基建", "协议", "Meshtastic Core"], test: (n) => /meshtastic\s*core|meshcore/.test(n) },
  {
    path: ["功能", "消息与频道"],
    test: (n) => /shiftmesh/.test(n) && /聊天|消息链路/.test(n),
  },
  { path: ["基建", "协议", "ShiftMesh"], test: (n) => /shiftmesh/.test(n) },
  {
    path: ["基建", "协议", "Meshtastic 公版"],
    test: (n) => /公版|meshtactic/.test(n),
  },
  { path: ["功能", "设备连接", "断线重连"], test: (n) => /重连|自动重连/.test(n) },
  { path: ["功能", "设备连接", "连接与配对"], test: (n) => /冷启动|配对|设备连接/.test(n) },
  { path: ["功能", "设备连接", "扫描与识别"], test: (n) => /扫描|协议识别/.test(n) },
  { path: ["功能", "设备连接"], test: (n) => /设备连接|ble/.test(n) },
  { path: ["功能", "设备配置", "托管模式"], test: (n) => /托管模式/.test(n) },
  { path: ["功能", "设备配置", "频点设置"], test: (n) => /频点/.test(n) },
  { path: ["功能", "消息与频道", "云建频道"], test: (n) => /云建频道/.test(n) },
  { path: ["功能", "消息与频道", "语音与图片"], test: (n) => /语音|图片消息/.test(n) },
  { path: ["功能", "消息与频道", "面对面分享"], test: (n) => /面对面分享/.test(n) },
  { path: ["功能", "消息与频道", "面对面建群"], test: (n) => /面对面建群/.test(n) },
  { path: ["功能", "消息与频道"], test: (n) => /消息收发/.test(n) },
  { path: ["基建", "固件 OTA"], test: (n) => /固件/.test(n) },
  { path: ["功能", "地图"], test: (n) => /地图/.test(n) },
];

const FOLDER_RULES: ClassifyRule[] = [
  { path: ["功能", "消息与频道", "语音与图片"], test: (n) => /语音|图片/.test(n) },
  { path: ["功能", "消息与频道", "面对面建群"], test: (n) => /面对面/.test(n) },
  {
    path: ["功能", "设备配置", "MQTT / Network / Channel"],
    test: (n) => /mqtt/.test(n),
  },
  { path: ["功能", "地图"], test: (n) => /地图|瓦片/.test(n) },
  { path: ["基建", "协议", "ShiftMesh"], test: (n) => /shiftmesh/.test(n) },
  { path: ["基建", "协议", "Meshtastic Core"], test: (n) => /core/.test(n) },
  { path: ["基建", "协议", "Meshtastic 公版"], test: (n) => /公版|meshtastic/.test(n) },
];

function isReleaseChore(normalized: string) {
  return /软著|备案|测试主线|国内版本上架/.test(normalized);
}

function isGenericChore(normalized: string) {
  return /^(联调|联调测试及bug修复|bug\s*修复)$/.test(normalized);
}

export function classifyMeshmsgTask(task: MeshmsgTaskHint): string[] | null {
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

export type AuthModuleNode = {
  name: string;
  children?: readonly AuthModuleNode[];
};

export type AuthModuleFlatNode = {
  name: string;
  path: string[];
  depth: number;
};

export type AuthTaskHint = {
  name: string;
  listKind?: string | null;
  listFolder?: string | null;
};

/** 用户中心: 客户端 / 功能 / 依赖 */
export const AUTH_MODULE_TREE = [
  {
    name: "客户端",
    children: [{ name: "托管登录页" }, { name: "账号门户" }, { name: "运营后台" }, { name: "App" }],
  },
  {
    name: "功能",
    children: [
      {
        name: "注册登录",
        children: [{ name: "邮箱" }, { name: "手机" }],
      },
      {
        name: "第三方登录",
        children: [
          { name: "微信" },
          { name: "Github" },
          { name: "Google" },
          { name: "Apple" },
          { name: "Bazaar" },
        ],
      },
      { name: "Token 与会话" },
      { name: "用户与组织资料" },
      {
        name: "账号安全",
        children: [
          { name: "修改密码" },
          { name: "修改邮箱" },
          { name: "修改手机号" },
          { name: "退出与注销" },
        ],
      },
      { name: "Device Flow" },
      { name: "组织 Access Key" },
      {
        name: "用户画像",
        children: [
          { name: "数据底座" },
          { name: "列表与详情" },
          { name: "漏斗" },
          { name: "运营建议" },
          { name: "账单展示" },
        ],
      },
      { name: "业务接入 Skill" },
    ],
  },
  {
    name: "依赖",
    children: [{ name: "GA" }, { name: "BigQuery" }, { name: "ClickHouse" }],
  },
] as const satisfies readonly AuthModuleNode[];

export function flattenAuthModuleTree(
  tree: readonly AuthModuleNode[] = AUTH_MODULE_TREE,
  prefix: string[] = [],
): AuthModuleFlatNode[] {
  const out: AuthModuleFlatNode[] = [];
  for (const node of tree) {
    const path = [...prefix, node.name];
    out.push({ name: node.name, path, depth: path.length - 1 });
    if (node.children?.length) out.push(...flattenAuthModuleTree(node.children, path));
  }
  return out;
}

type ClassifyRule = {
  path: string[];
  test: (normalized: string) => boolean;
};

const RULES: ClassifyRule[] = [
  { path: ["功能", "业务接入 Skill"], test: (n) => /skil/.test(n) },
  { path: ["依赖", "BigQuery"], test: (n) => /bigquery/.test(n) },
  { path: ["依赖", "ClickHouse"], test: (n) => /clickhouse/.test(n) },
  { path: ["依赖", "GA"], test: (n) => /\bga\b/.test(n) },
  { path: ["功能", "第三方登录", "Bazaar"], test: (n) => /bazaar|barzaar/.test(n) },
  {
    path: ["功能", "第三方登录"],
    test: (n) => [/github/, /google/, /apple/].filter((re) => re.test(n)).length >= 2,
  },
  { path: ["功能", "第三方登录", "Github"], test: (n) => /github/.test(n) },
  { path: ["功能", "第三方登录", "Google"], test: (n) => /google/.test(n) },
  { path: ["功能", "第三方登录", "Apple"], test: (n) => /apple/.test(n) },
  { path: ["功能", "注册登录"], test: (n) => /手机/.test(n) && /微信/.test(n) },
  { path: ["功能", "第三方登录", "微信"], test: (n) => /微信/.test(n) },
  { path: ["功能", "注册登录", "手机"], test: (n) => /手机/.test(n) },
  { path: ["功能", "注册登录", "邮箱"], test: (n) => /邮件|邮箱|email/.test(n) },
  { path: ["功能", "用户画像", "账单展示"], test: (n) => /账单|计量中心/.test(n) },
  { path: ["功能", "用户画像", "漏斗"], test: (n) => /漏斗|funnel|平台进度/.test(n) },
  { path: ["功能", "用户画像", "运营建议"], test: (n) => /运营建议/.test(n) },
  {
    path: ["功能", "用户画像", "数据底座"],
    test: (n) => /数据模型|快照\s*job|数据底座/.test(n),
  },
  {
    path: ["功能", "用户画像", "列表与详情"],
    test: (n) => /用户列表|用户详情|摘要展示|行为概览/.test(n),
  },
  { path: ["功能", "用户画像"], test: (n) => /画像/.test(n) },
  { path: ["功能", "用户与组织资料"], test: (n) => /用户资料|组织资料|基础资料/.test(n) },
  { path: ["功能", "Device Flow"], test: (n) => /device\s*flow/.test(n) },
  { path: ["功能", "组织 Access Key"], test: (n) => /access\s*key/.test(n) },
  { path: ["功能", "Token 与会话"], test: (n) => /token|会话|refresh/.test(n) },
];

const FOLDER_RULES: ClassifyRule[] = [
  { path: ["功能", "用户画像", "数据底座"], test: (n) => /数据底座/.test(n) },
  { path: ["功能", "用户画像", "运营建议"], test: (n) => /运营建议/.test(n) },
  { path: ["功能", "用户画像", "漏斗"], test: (n) => /漏斗/.test(n) },
  { path: ["功能", "用户画像", "账单展示"], test: (n) => /订单|账单/.test(n) },
  { path: ["功能", "用户画像", "列表与详情"], test: (n) => /列表与详情/.test(n) },
  { path: ["功能", "业务接入 Skill"], test: (n) => /skill|bazaar|barzaar/.test(n) },
  { path: ["功能", "用户画像"], test: (n) => /画像/.test(n) },
  { path: ["功能", "注册登录"], test: (n) => /中国站|国际站|账号/.test(n) },
];

function isGenericAuthChore(normalized: string) {
  return /测试及bug|bug\s*修复|架构评审|一轮测试|^测试$/.test(normalized);
}

export function classifyAuthTask(task: AuthTaskHint): string[] | null {
  const normalized = task.name.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return null;
  if (!isGenericAuthChore(normalized)) {
    const hit = RULES.find((rule) => rule.test(normalized))?.path;
    if (hit) return hit;
  }
  const folder = (task.listFolder ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!folder) return null;
  return FOLDER_RULES.find((rule) => rule.test(folder))?.path ?? null;
}

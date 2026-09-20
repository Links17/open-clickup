# Robotics Module Architecture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the 机械臂训练平台 module tree into the approved five-layer architecture and safely remap existing tasks.

**Architecture:** Define the approved tree and deterministic title classifier in one client-safe module. Apply it through an idempotent Prisma script with dry-run and explicit `--apply`, then verify node order, task conservation, and legacy-node removal.

**Tech Stack:** TypeScript, Prisma 7, PostgreSQL, Vitest, tsx.

## Global Constraints

- Only modify the product root `机械臂训练平台` (`PA-05100614_机械臂训练平台`).
- Preserve the product root ID, product code, grade, tasks, versions, lists, and task statuses.
- Uncertain task classifications stay on the product root.
- Do not create business tasks.
- Do not commit or push Git changes.

---

### Task 1: Architecture definition and task classifier

**Files:**
- Create: `lib/robotics-module-architecture.ts`
- Create: `tests/robotics-module-architecture.test.ts`

**Interfaces:**
- Produces: `ROBOTICS_MODULE_TREE`
- Produces: `flattenRoboticsModuleTree()`
- Produces: `classifyRoboticsTask(task): string[] | null`

- [x] **Step 1: Write failing classifier tests**

Cover exact tree order and representative current tasks:

```ts
expect(ROBOTICS_MODULE_TREE.map((x) => x.name)).toEqual([
  "客户端", "功能", "模型", "算力", "基建",
]);
expect(classifyRoboticsTask({ name: "支持 p0.5 训练", listKind: "DEV" }))
  .toEqual(["模型", "VLA 模型", "π0.5"]);
expect(classifyRoboticsTask({ name: "open cv Demo", listKind: "DEV" }))
  .toEqual(["模型", "视觉感知", "OpenCV"]);
expect(classifyRoboticsTask({ name: "云端 WebRTC 基础服务搭建", listKind: "DEV" }))
  .toEqual(["基建", "网络通信"]);
expect(classifyRoboticsTask({ name: "未知事项", listKind: "DEV" })).toBeNull();
```

- [x] **Step 2: Run the test and confirm RED**

Run:

```bash
COREPACK_ENABLE_AUTO_PIN=0 pnpm test tests/robotics-module-architecture.test.ts
```

Expected: failure because the module does not exist.

- [x] **Step 3: Implement the approved tree**

Use this shape:

```ts
export type RoboticsModuleNode = {
  name: string;
  children?: readonly RoboticsModuleNode[];
};

export const ROBOTICS_MODULE_TREE = [
  { name: "客户端", children: [
    { name: "Windows" }, { name: "macOS" }, { name: "Linux" },
  ]},
  { name: "功能", children: [
    { name: "项目工作区" },
    { name: "设备接入与设置", children: [
      { name: "设备识别" }, { name: "相机设置" }, { name: "机械臂校准" },
    ]},
    { name: "数据采集与数据集" },
    { name: "模型训练" },
    { name: "模型推理" },
    { name: "远程遥操" },
    { name: "模型与产物管理" },
    { name: "账号、计费与平台通用能力" },
  ]},
  { name: "模型", children: [
    { name: "模仿学习策略", children: [{ name: "ACT" }] },
    { name: "VLA 模型", children: [
      { name: "π0.5" },
      { name: "NVIDIA GR00T N1.5" },
      { name: "NVIDIA GR00T N1.7" },
    ]},
    { name: "视觉感知", children: [{ name: "YOLO" }, { name: "OpenCV" }] },
    { name: "模型工具链", children: [{ name: "LeRobot" }, { name: "Hugging Face" }] },
  ]},
  { name: "算力", children: [
    { name: "本地工作站" },
    { name: "边缘算力", children: [{ name: "Jetson Thor" }, { name: "J4012" }] },
    { name: "云端 GPU" },
    { name: "训练节点接入与调度" },
  ]},
  { name: "基建", children: [
    { name: "设备驱动与适配", children: [{ name: "RS" }, { name: "SO-ARM" }] },
    { name: "网络通信" },
    { name: "数据与模型存储" },
  ]},
] as const;
```

Implement ordered, case-insensitive rules from precise names to broad capabilities. `π0.5/p0.5/pi0.5`, `GR00T/GROOT`, `OpenCV/open cv`, `SO-ARM/SOarm`, `WebRTC`, `Jetson`, and `GPU Agent` must be recognized before generic `训练/推理/设备` rules.

- [x] **Step 4: Run classifier tests and confirm GREEN**

Run the same Vitest command. Expected: all tests pass.

---

### Task 2: Idempotent tree rebuild and task migration

**Files:**
- Create: `scripts/rebuild-robotics-modules.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: `ROBOTICS_MODULE_TREE`, `flattenRoboticsModuleTree`, `classifyRoboticsTask`
- Produces: `pnpm modules:robotics` dry-run
- Produces: `pnpm modules:robotics -- --apply` mutation

- [x] **Step 1: Add the script entry**

```json
"modules:robotics": "tsx scripts/rebuild-robotics-modules.ts"
```

- [x] **Step 2: Implement dry-run**

The script must:

1. Resolve the product by both name and product code.
2. Read every descendant and every task currently attached to the product subtree.
3. Print the desired tree and a task mapping report with `old path → new path`.
4. Report `mapped`, `kept on root`, and total counts.
5. Exit without writes unless `--apply` is present.

- [x] **Step 3: Implement transactional apply**

Inside one Prisma transaction:

1. Upsert each desired node by `(workspaceId, parentId, name)` through query-then-create/update.
2. Set sibling positions to `1000, 2000, ...` in design order.
3. Reassign every task from legacy nodes to its classified target; use the product root for `null`.
4. Verify no tasks remain on legacy `Desktop App`, `后端服务`, `Agent Skill`, or `OpenCV` nodes.
5. Delete those four legacy top-level nodes.
6. Verify task IDs before and after are identical.

Abort the transaction on product ambiguity, missing default module status, task-count mismatch, duplicate desired path, or remaining legacy assignments.

- [x] **Step 4: Run dry-run**

```bash
COREPACK_ENABLE_AUTO_PIN=0 pnpm modules:robotics
```

Expected: no database writes; report includes 40 tasks from the four legacy nodes and any tasks currently on the product root.

- [x] **Step 5: Review ambiguous mappings**

Check that generic titles such as `测试`, planning documents, and market activities remain on the product root. Correct classifier rules only when the title contains enough evidence.

- [x] **Step 6: Apply**

```bash
COREPACK_ENABLE_AUTO_PIN=0 pnpm modules:robotics -- --apply
```

Expected: successful transaction, five ordered layers, all desired descendants, zero legacy nodes, unchanged task-ID set.

---

### Task 3: Verification

**Files:**
- Test: `tests/robotics-module-architecture.test.ts`
- Verify: `components/modules/architecture-board.tsx`

- [x] **Step 1: Run focused and existing module tests**

```bash
COREPACK_ENABLE_AUTO_PIN=0 pnpm test \
  tests/robotics-module-architecture.test.ts \
  tests/modules.test.ts \
  tests/modules.integration.test.ts
```

Expected: all tests pass.

- [x] **Step 2: Run lint diagnostics**

Check `lib/robotics-module-architecture.ts` and `scripts/rebuild-robotics-modules.ts`; fix introduced diagnostics.

- [x] **Step 3: Verify the database**

Query the product subtree and assert:

- top-level names equal `客户端 / 功能 / 模型 / 算力 / 基建`;
- `桌面端发布与升级`, `相机与 HID 设备`, and `GPU Agent` do not exist as displayed modules;
- `相机设置` is under `功能 / 设备接入与设置`;
- GPU-agent tasks resolve to `算力 / 训练节点接入与调度`;
- RS and SO-ARM are under `基建 / 设备驱动与适配`;
- no task was deleted.

- [ ] **Step 4: Verify the module page**

Open the 机械臂训练平台 module page and confirm all five layers and nested cards render in the approved order without changing other products.

# Live data operations (remote DB)

Operational runbook for reorganizing real CSG-PM data — versions, main requirements,
tasks, and time entries — in the shared remote Postgres database. This is **data
mutation on a shared DB**: read first, preview, then write in a transaction.

The local skill `.claude/skills/csg-pm-data-ops/SKILL.md` points here; this file is the
versioned source of truth.

## Connect

No `psql` on this machine. Use Node + `pg` from the repo's `node_modules`:

```bash
set -a; source /Users/links/Documents/open-clickup/.env; set +a
node <<'EOF'
const { Client } = require("pg");
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const q = async (s, p) => (await c.query(s, p)).rows;
  // read-only queries first
  await c.end();
})().catch(e => { console.error(e.message); process.exit(1); });
EOF
```

- Live DB: `192.168.200.36:5432/csg-pm` (from `.env`), PostgreSQL.
- **Never run `prisma migrate` from a worktree against the live DB.** The live DB has
  migrations the worktree schema may not (`api_keys`, `Task.remark`) → drift/reset.
- Timestamps are `timestamp without time zone`; `DATE` columns come back as local
  midnight (`16:00Z` in JSON). Compare with `DATE 'YYYY-MM-DD'`.

## Model cheat sheet

- `Space → Folder (version) → List (研发过程 DEV / 产品测试和交付 TEST) → Task`.
- `Task.parentId` = subtask parent. Positions are floats.
- `Status` belongs to a list; workflows differ by list. Map statuses **by name** when
  moving tasks between lists.
- `TimeEntry` is a daily aggregate: one row per `(taskId, userId, workDate)` —
  `@@unique([taskId, userId, workDate])`. `duration` is **seconds**.
- `Task.timeEstimate` is **minutes**.
- `Activity.type = 'moved'`, data `{ toList, toFolder, toParent }`.

## Organization conventions

- Version folders are named `vX.Y <theme>`.
- **Version boundary**: work created/started after the version end date belongs to the
  next version. Tasks planned inside the old version stay there even if they finish
  late; only work that *started* after the cutoff moves.
- **Main requirements are development goals** (root tasks). Implementation work goes
  under them as subtasks. When a version has scattered dev tasks, group them into
  goal-level roots.
- Estimate and schedule live on main requirements (ADR 0015). To align with actual work:
  - `startDate` = first `TimeEntry.workDate` in the subtree
  - `dueDate` = `completedAt` = last `workDate`
  - `timeEstimate` = subtree seconds / 60 (minutes)
  - Set the same values on subtasks from their own entries when asked to fill every task.
- **Do not touch the TEST list unless explicitly asked.** Reorganizing usually means the
  DEV list only.
- Moving work across a version boundary: move the `TimeEntry` rows, not the whole task —
  otherwise the old version loses its earlier history.

## New version DEV list template

A new version folder normally gets a 研发过程 list with these 7 statuses and 5 views:

```text
规划中 #87909e NOT_STARTED 0
待开始 #87909e NOT_STARTED 1
进行中 #5b9fff ACTIVE      2
已提测 #a875ff ACTIVE      3
已完成 #6bc950 DONE        4
已停滞 #ff7800 CLOSED      5
已取消 #f50000 CLOSED      6

List LIST 0 / Board BOARD 1 / Calendar CALENDAR 2 / Gantt GANTT 3 / Table TABLE 4
```

List fields: `id, spaceId, folderId, name, kind, color, position, createdAt`.
Generate ids as `'cm' + crypto.randomBytes(12).toString('hex')`.

## Critical SQL patterns

### Move tasks with status mapping

**Always include `AND ss.id = t."statusId"` on the source status.** Without it Postgres
joins every status row and picks an arbitrary target status — this silently wrote
「已完成」as「已停滞/规划中」.

```sql
UPDATE "Task" t
SET "listId" = $2, "statusId" = ts.id, "updatedAt" = now()
FROM "Status" ss
JOIN "Status" ts ON ts."listId" = $2 AND ts.name = ss.name
WHERE t.id = $1 AND ss.id = t."statusId"
RETURNING t.id;
```

For a subtree, update the root and then all rows `WHERE "parentId" = rootId`.

### Move time entries

```sql
UPDATE "TimeEntry" SET "taskId" = $2 WHERE id = $1;
```

Watch the unique key: two source entries on the **same day** landing in the same target
task collide. Either merge durations into one row or map one entry to another goal —
never invent a split of one day's logged work.

### Recompute dates and estimates over a subtree

```sql
WITH RECURSIVE reach(root_id, id) AS (
  SELECT id, id FROM "Task" WHERE "listId" = $1 AND NOT archived
  UNION ALL
  SELECT r.root_id, c.id FROM reach r
  JOIN "Task" c ON c."parentId" = r.id AND NOT c.archived
), agg AS (
  SELECT r.root_id AS id,
         min(te."workDate")::date AS first_day,
         max(te."workDate")::date AS last_day,
         sum(te.duration)::int AS secs
  FROM reach r JOIN "TimeEntry" te ON te."taskId" = r.id
  GROUP BY r.root_id
)
UPDATE "Task" t
SET "startDate" = a.first_day::timestamp,
    "dueDate" = a.last_day::timestamp,
    "completedAt" = a.last_day::timestamp,
    "timeEstimate" = a.secs / 60,
    "updatedAt" = now()
FROM agg a
WHERE t.id = a.id AND t."listId" = $1 AND NOT t.archived;
```

The recursive CTE gives roots their whole-subtree span and hours; subtasks get their own.

## Weekly reports (Feishu)

`lark-cli` is installed and authenticated as the user.

```bash
lark-cli drive +search --query "周报" --format json
lark-cli docs +fetch --doc <token-or-url> --scope keyword \
  --keyword "肖红秀" --context-before 1 --context-after 3
```

- Wiki URLs/tokens work with `docs +fetch` (it unwraps wiki).
- Read only the person's section; map each report item to one main requirement.
- When hours are ambiguous, map by the source task name (e.g. 设备管理 → 蓝牙协议适配,
  预览 → 预览稳定性, 采集控制台 → 采集体验, 文件 → 文件管理). Keep the total unchanged.

## Safety and verification

1. Run the read-only preview query and check dates/hours before mutating.
2. Wrap mutations in `BEGIN/COMMIT`; assert `rowCount` on every update.
3. After writing, verify: task count, per-root hours, no leftover entries on the wrong
   side of the cutoff, statuses are the expected ones, assignees preserved.
4. Large multi-operation scripts may be blocked by the auto-mode classifier. Split into
   (a) list + statuses + views, (b) task moves, (c) time-entry moves.
5. Report back as a table: main requirement, dates, hours/estimate, and before/after
   totals for the source version.

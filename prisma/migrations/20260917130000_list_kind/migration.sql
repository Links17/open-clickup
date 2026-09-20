-- CreateEnum
CREATE TYPE "ListKind" AS ENUM ('PLANNING', 'DEV', 'TEST', 'MARKET');

-- AlterTable
ALTER TABLE "List" ADD COLUMN "kind" "ListKind" NOT NULL DEFAULT 'DEV';

-- Season lists by name
UPDATE "List" SET "name" = '产品规划', "kind" = 'PLANNING'
WHERE "name" IN ('产品规划和预研', '产品规划');

UPDATE "List" SET "kind" = 'TEST' WHERE "name" = '产品测试和交付';
UPDATE "List" SET "kind" = 'MARKET' WHERE "name" = '市场运营';
UPDATE "List" SET "kind" = 'DEV' WHERE "name" = '研发过程';

-- PLANNING: keep 规划中 / 进行中 / 已完成 / 已取消
INSERT INTO "Status" (id, "listId", name, color, type, position)
SELECT gen_random_uuid()::text, l.id, v.name, v.color, v.type::"StatusType", v.position
FROM "List" l
CROSS JOIN (VALUES
  ('规划中', '#87909e', 'NOT_STARTED', 0::float),
  ('进行中', '#5b9fff', 'ACTIVE', 1::float),
  ('已完成', '#6bc950', 'DONE', 2::float),
  ('已取消', '#f50000', 'CLOSED', 3::float)
) AS v(name, color, type, position)
WHERE l.kind = 'PLANNING'
  AND NOT EXISTS (SELECT 1 FROM "Status" s WHERE s."listId" = l.id AND s.name = v.name);

UPDATE "Task" t SET "statusId" = keep.id
FROM "List" l
JOIN "Status" old ON old."listId" = l.id
JOIN "Status" keep ON keep."listId" = l.id AND keep.name = '规划中'
WHERE t."listId" = l.id AND l.kind = 'PLANNING' AND t."statusId" = old.id AND old.name = '待开始';

UPDATE "Task" t SET "statusId" = keep.id
FROM "List" l
JOIN "Status" old ON old."listId" = l.id
JOIN "Status" keep ON keep."listId" = l.id AND keep.name = '进行中'
WHERE t."listId" = l.id AND l.kind = 'PLANNING' AND t."statusId" = old.id AND old.name = '已提测';

UPDATE "Task" t SET "statusId" = keep.id
FROM "List" l
JOIN "Status" old ON old."listId" = l.id
JOIN "Status" keep ON keep."listId" = l.id AND keep.name = '已取消'
WHERE t."listId" = l.id AND l.kind = 'PLANNING' AND t."statusId" = old.id AND old.name = '已停滞';

DELETE FROM "Status" s
USING "List" l
WHERE s."listId" = l.id AND l.kind = 'PLANNING'
  AND s.name NOT IN ('规划中', '进行中', '已完成', '已取消')
  AND NOT EXISTS (SELECT 1 FROM "Task" t WHERE t."statusId" = s.id);

UPDATE "Status" s SET position = v.position
FROM "List" l,
(VALUES ('规划中', 0::float), ('进行中', 1::float), ('已完成', 2::float), ('已取消', 3::float)) AS v(name, position)
WHERE s."listId" = l.id AND l.kind = 'PLANNING' AND s.name = v.name;

-- TEST: 待测试 / 测试中 / 已通过 / 已打回 / 已停滞 / 已取消
INSERT INTO "Status" (id, "listId", name, color, type, position)
SELECT gen_random_uuid()::text, l.id, v.name, v.color, v.type::"StatusType", v.position
FROM "List" l
CROSS JOIN (VALUES
  ('待测试', '#87909e', 'NOT_STARTED', 0::float),
  ('测试中', '#5b9fff', 'ACTIVE', 1::float),
  ('已通过', '#6bc950', 'DONE', 2::float),
  ('已打回', '#ff7800', 'ACTIVE', 3::float),
  ('已停滞', '#ff7800', 'CLOSED', 4::float),
  ('已取消', '#f50000', 'CLOSED', 5::float)
) AS v(name, color, type, position)
WHERE l.kind = 'TEST'
  AND NOT EXISTS (SELECT 1 FROM "Status" s WHERE s."listId" = l.id AND s.name = v.name);

UPDATE "Task" t SET "statusId" = keep.id
FROM "List" l
JOIN "Status" old ON old."listId" = l.id
JOIN "Status" keep ON keep."listId" = l.id AND keep.name = '待测试'
WHERE t."listId" = l.id AND l.kind = 'TEST' AND t."statusId" = old.id AND old.name IN ('规划中', '待开始');

UPDATE "Task" t SET "statusId" = keep.id
FROM "List" l
JOIN "Status" old ON old."listId" = l.id
JOIN "Status" keep ON keep."listId" = l.id AND keep.name = '测试中'
WHERE t."listId" = l.id AND l.kind = 'TEST' AND t."statusId" = old.id AND old.name IN ('进行中', '已提测');

UPDATE "Task" t SET "statusId" = keep.id
FROM "List" l
JOIN "Status" old ON old."listId" = l.id
JOIN "Status" keep ON keep."listId" = l.id AND keep.name = '已通过'
WHERE t."listId" = l.id AND l.kind = 'TEST' AND t."statusId" = old.id AND old.name = '已完成';

DELETE FROM "Status" s
USING "List" l
WHERE s."listId" = l.id AND l.kind = 'TEST'
  AND s.name NOT IN ('待测试', '测试中', '已通过', '已打回', '已停滞', '已取消')
  AND NOT EXISTS (SELECT 1 FROM "Task" t WHERE t."statusId" = s.id);

UPDATE "Status" s SET position = v.position
FROM "List" l,
(VALUES
  ('待测试', 0::float),
  ('测试中', 1::float),
  ('已通过', 2::float),
  ('已打回', 3::float),
  ('已停滞', 4::float),
  ('已取消', 5::float)
) AS v(name, position)
WHERE s."listId" = l.id AND l.kind = 'TEST' AND s.name = v.name;

-- Planning / market lists do not record hours
DELETE FROM "TimeEntry" te
USING "Task" t, "List" l
WHERE te."taskId" = t.id AND t."listId" = l.id AND l.kind NOT IN ('DEV', 'TEST');

UPDATE "Task" t SET "timeEstimate" = NULL
FROM "List" l
WHERE t."listId" = l.id AND l.kind NOT IN ('DEV', 'TEST');

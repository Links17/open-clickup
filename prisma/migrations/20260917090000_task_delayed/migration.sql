-- AlterTable
ALTER TABLE "Task" ADD COLUMN "delayed" BOOLEAN NOT NULL DEFAULT false;

-- Backfill completion timestamp for CLOSED (and DONE missing completedAt)
UPDATE "Task" AS t
SET "completedAt" = COALESCE(t."completedAt", t."updatedAt")
FROM "Status" AS s
WHERE t."statusId" = s.id
  AND s.type IN ('DONE', 'CLOSED')
  AND t."completedAt" IS NULL;

-- Incomplete past due, or completed after the due day
UPDATE "Task" AS t
SET "delayed" = true
FROM "Status" AS s
WHERE t."statusId" = s.id
  AND t."dueDate" IS NOT NULL
  AND (
    (
      s.type IN ('DONE', 'CLOSED')
      AND t."completedAt" IS NOT NULL
      AND t."completedAt"::date > t."dueDate"::date
    )
    OR (
      s.type NOT IN ('DONE', 'CLOSED')
      AND t."dueDate"::date < CURRENT_DATE
    )
  );

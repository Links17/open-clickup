-- AlterTable
ALTER TABLE "Folder" ADD COLUMN "targetLaunchAt" DATE;
ALTER TABLE "Folder" ADD COLUMN "statusId" TEXT;

-- Workspaces created after module-status seed might still have no rows
INSERT INTO "WorkspaceModuleStatus" ("id", "workspaceId", "name", "color", "type", "position")
SELECT 'ms1_' || w.id, w.id, '规划', '#87909e', 'NOT_STARTED'::"StatusType", 0
FROM "Workspace" w
WHERE NOT EXISTS (
  SELECT 1 FROM "WorkspaceModuleStatus" s WHERE s."workspaceId" = w.id
);

UPDATE "Folder" AS f
SET "statusId" = (
  SELECT wms.id
  FROM "Space" s
  JOIN "WorkspaceModuleStatus" wms ON wms."workspaceId" = s."workspaceId"
  WHERE s.id = f."spaceId"
  ORDER BY wms.position ASC, wms.name ASC
  LIMIT 1
)
WHERE f."statusId" IS NULL;

ALTER TABLE "Folder" ALTER COLUMN "statusId" SET NOT NULL;

CREATE INDEX "Folder_statusId_idx" ON "Folder"("statusId");

ALTER TABLE "Folder" ADD CONSTRAINT "Folder_statusId_fkey"
  FOREIGN KEY ("statusId") REFERENCES "WorkspaceModuleStatus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

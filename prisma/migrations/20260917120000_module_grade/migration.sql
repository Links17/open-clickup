-- CreateEnum
CREATE TYPE "ProductGrade" AS ENUM ('S', 'A', 'B', 'C');

-- AlterTable
ALTER TABLE "FeatureModule" ADD COLUMN "grade" "ProductGrade" NOT NULL DEFAULT 'C';

-- Product roots: S / A / B, everything else stays C
UPDATE "FeatureModule"
SET "grade" = 'S'
WHERE "parentId" IS NULL AND "name" IN (
  '机械臂训练平台',
  'SenseCraft Vibe Coding',
  'SenseCraft HMI',
  '运维',
  '用户中心',
  '计量中心',
  '支付中心'
);

UPDATE "FeatureModule"
SET "grade" = 'A'
WHERE "parentId" IS NULL AND "name" = 'SenseCraft Voice';

UPDATE "FeatureModule"
SET "grade" = 'B'
WHERE "parentId" IS NULL AND "name" IN (
  'MeshMSG',
  'Helium',
  '设备管理平台'
);

-- Sidebar space order: S → A → B → C, listed names first within a grade
UPDATE "Space" SET "position" = CASE "name"
  WHEN '机械臂训练平台' THEN 1000
  WHEN 'SenseCraft Vibe Coding' THEN 2000
  WHEN 'SenseCraft HMI' THEN 3000
  WHEN '运维' THEN 4000
  WHEN '用户中心' THEN 5000
  WHEN '计量中心' THEN 6000
  WHEN '支付中心' THEN 7000
  WHEN 'SenseCraft Voice' THEN 10000
  WHEN 'MeshMSG' THEN 20000
  WHEN 'Helium' THEN 21000
  WHEN '设备管理平台' THEN 22000
  ELSE 30000 + "position"
END;

-- CreateEnum
CREATE TYPE "ProductLifecycle" AS ENUM ('PLANNING', 'ACTIVE', 'MAINTENANCE', 'STALLED');

-- AlterTable
ALTER TABLE "FeatureModule" ADD COLUMN "lifecycle" "ProductLifecycle" NOT NULL DEFAULT 'ACTIVE';

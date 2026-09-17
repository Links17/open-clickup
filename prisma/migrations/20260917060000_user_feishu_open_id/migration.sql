-- AlterTable
ALTER TABLE "User" ADD COLUMN "feishuOpenId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_feishuOpenId_key" ON "User"("feishuOpenId");

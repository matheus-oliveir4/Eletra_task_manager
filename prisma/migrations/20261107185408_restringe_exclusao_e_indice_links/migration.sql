-- DropForeignKey
ALTER TABLE "access_link" DROP CONSTRAINT "access_link_createdById_fkey";

-- DropForeignKey
ALTER TABLE "access_link" DROP CONSTRAINT "access_link_revokedById_fkey";

-- DropForeignKey
ALTER TABLE "access_link" DROP CONSTRAINT "access_link_userId_fkey";

-- DropForeignKey
ALTER TABLE "audit_log" DROP CONSTRAINT "audit_log_actorId_fkey";

-- DropForeignKey
ALTER TABLE "user" DROP CONSTRAINT "user_createdById_fkey";

-- CreateIndex
CREATE INDEX "access_link_userId_createdAt_idx" ON "access_link"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_link" ADD CONSTRAINT "access_link_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_link" ADD CONSTRAINT "access_link_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_link" ADD CONSTRAINT "access_link_revokedById_fkey" FOREIGN KEY ("revokedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

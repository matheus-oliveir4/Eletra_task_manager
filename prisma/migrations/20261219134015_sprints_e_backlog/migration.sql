-- CreateEnum
CREATE TYPE "SprintStatus" AS ENUM ('PLANNED', 'ACTIVE', 'CLOSED', 'CANCELED');

-- CreateEnum
CREATE TYPE "SprintOutcome" AS ENUM ('COMPLETED', 'RETURNED', 'TRANSFERRED', 'CANCELED');

-- AlterTable
ALTER TABLE "task" ADD COLUMN     "backlogPosition" INTEGER;

-- CreateTable
CREATE TABLE "sprint" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "goal" TEXT,
    "description" TEXT,
    "ownerId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "SprintStatus" NOT NULL DEFAULT 'PLANNED',
    "startedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "canceledAt" TIMESTAMP(3),
    "canceledById" TEXT,
    "summary" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sprint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sprint_task" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sprintId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "addedById" TEXT NOT NULL,
    "removedAt" TIMESTAMP(3),
    "removedById" TEXT,
    "outcome" "SprintOutcome",
    "baselineSet" BOOLEAN NOT NULL DEFAULT false,
    "baselineEstimateMinutes" INTEGER,

    CONSTRAINT "sprint_task_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sprint_projectId_status_idx" ON "sprint"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "sprint_projectId_nameKey_key" ON "sprint"("projectId", "nameKey");

-- CreateIndex
CREATE INDEX "sprint_task_sprintId_removedAt_idx" ON "sprint_task"("sprintId", "removedAt");

-- CreateIndex
CREATE INDEX "sprint_task_taskId_idx" ON "sprint_task"("taskId");

-- CreateIndex
CREATE INDEX "task_projectId_backlogPosition_idx" ON "task"("projectId", "backlogPosition");

-- AddForeignKey
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_canceledById_fkey" FOREIGN KEY ("canceledById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_task" ADD CONSTRAINT "sprint_task_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_task" ADD CONSTRAINT "sprint_task_sprintId_fkey" FOREIGN KEY ("sprintId") REFERENCES "sprint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_task" ADD CONSTRAINT "sprint_task_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_task" ADD CONSTRAINT "sprint_task_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_task" ADD CONSTRAINT "sprint_task_removedById_fkey" FOREIGN KEY ("removedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECKs e índice parcial (R1 da especificação da Tarefa 06a)
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_period" CHECK ("endsAt" > "startsAt");
ALTER TABLE "sprint_task" ADD CONSTRAINT "sprint_task_outcome" CHECK (("removedAt" IS NULL) = ("outcome" IS NULL));
ALTER TABLE "task" ADD CONSTRAINT "task_backlog_root" CHECK ("backlogPosition" IS NULL OR "parentId" IS NULL);
CREATE UNIQUE INDEX "sprint_task_one_open" ON "sprint_task"("taskId") WHERE ("removedAt" IS NULL);

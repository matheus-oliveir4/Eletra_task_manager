-- CreateEnum
CREATE TYPE "TaskType" AS ENUM ('ACTIVITY', 'FIX', 'DELIVERABLE');

-- CreateEnum
CREATE TYPE "StatusCategory" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'DONE', 'CANCELED');

-- CreateEnum
CREATE TYPE "StatusColor" AS ENUM ('NEUTRAL', 'PRIMARY', 'INFO', 'SUCCESS', 'WARNING', 'DANGER', 'LIME');

-- AlterTable
ALTER TABLE "organization" ADD COLUMN     "taskSeq" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "task_status" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "color" "StatusColor" NOT NULL,
    "category" "StatusCategory" NOT NULL,
    "position" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_status_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_list" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "archivedById" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_list_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "parentId" TEXT,
    "depth" INTEGER NOT NULL DEFAULT 0,
    "listId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" "TaskType" NOT NULL DEFAULT 'ACTIVITY',
    "acceptanceCriteria" TEXT,
    "statusId" TEXT NOT NULL,
    "priority" "ProjectPriority" NOT NULL DEFAULT 'MEDIUM',
    "assigneeId" TEXT,
    "startDate" DATE,
    "dueDate" DATE,
    "estimateMinutes" INTEGER,
    "blockedReason" TEXT,
    "blockedOwnerId" TEXT,
    "blockedAt" TIMESTAMP(3),
    "blockedById" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedById" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_collaborator" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "addedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_collaborator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checklist_item" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "checklist_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "task_status_projectId_position_idx" ON "task_status"("projectId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "task_status_projectId_nameKey_key" ON "task_status"("projectId", "nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "task_list_projectId_nameKey_key" ON "task_list"("projectId", "nameKey");

-- CreateIndex
CREATE INDEX "task_projectId_archivedAt_idx" ON "task"("projectId", "archivedAt");

-- CreateIndex
CREATE INDEX "task_parentId_idx" ON "task"("parentId");

-- CreateIndex
CREATE INDEX "task_assigneeId_idx" ON "task"("assigneeId");

-- CreateIndex
CREATE INDEX "task_statusId_idx" ON "task"("statusId");

-- CreateIndex
CREATE INDEX "task_listId_idx" ON "task"("listId");

-- CreateIndex
CREATE UNIQUE INDEX "task_organizationId_number_key" ON "task"("organizationId", "number");

-- CreateIndex
CREATE INDEX "task_collaborator_userId_idx" ON "task_collaborator"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "task_collaborator_taskId_userId_key" ON "task_collaborator"("taskId", "userId");

-- CreateIndex
CREATE INDEX "checklist_item_taskId_position_idx" ON "checklist_item"("taskId", "position");

-- AddForeignKey
ALTER TABLE "task_status" ADD CONSTRAINT "task_status_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_status" ADD CONSTRAINT "task_status_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_list" ADD CONSTRAINT "task_list_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_list" ADD CONSTRAINT "task_list_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_list" ADD CONSTRAINT "task_list_archivedById_fkey" FOREIGN KEY ("archivedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_list" ADD CONSTRAINT "task_list_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_listId_fkey" FOREIGN KEY ("listId") REFERENCES "task_list"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "task_status"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_blockedOwnerId_fkey" FOREIGN KEY ("blockedOwnerId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_blockedById_fkey" FOREIGN KEY ("blockedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_archivedById_fkey" FOREIGN KEY ("archivedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task" ADD CONSTRAINT "task_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_collaborator" ADD CONSTRAINT "task_collaborator_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_collaborator" ADD CONSTRAINT "task_collaborator_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_collaborator" ADD CONSTRAINT "task_collaborator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_collaborator" ADD CONSTRAINT "task_collaborator_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checklist_item" ADD CONSTRAINT "checklist_item_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checklist_item" ADD CONSTRAINT "checklist_item_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "checklist_item" ADD CONSTRAINT "checklist_item_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECKs (D1, R1, D5, D11)
ALTER TABLE "task" ADD CONSTRAINT "task_depth" CHECK ("depth" BETWEEN 0 AND 2);
ALTER TABLE "task" ADD CONSTRAINT "task_due_after_start" CHECK ("startDate" IS NULL OR "dueDate" IS NULL OR "dueDate" >= "startDate");
ALTER TABLE "task" ADD CONSTRAINT "task_list_root" CHECK (("parentId" IS NULL) = ("listId" IS NOT NULL));
ALTER TABLE "task" ADD CONSTRAINT "task_parent_depth" CHECK (("parentId" IS NULL) = ("depth" = 0));
ALTER TABLE "task" ADD CONSTRAINT "task_block_fields" CHECK (num_nonnulls("blockedReason", "blockedAt", "blockedById") IN (0, 3) AND ("blockedOwnerId" IS NULL OR "blockedReason" IS NOT NULL));
ALTER TABLE "task" ADD CONSTRAINT "task_estimate" CHECK ("estimateMinutes" IS NULL OR "estimateMinutes" BETWEEN 0 AND 5999940);

-- padrões: início
INSERT INTO "task_status" ("id", "organizationId", "projectId", "name", "nameKey", "color", "category", "position", "updatedAt")
SELECT gen_random_uuid()::text, p."organizationId", p."id", d.name, d.name_key, d.color::"StatusColor", d.category::"StatusCategory", d.position, CURRENT_TIMESTAMP
FROM "project" p
CROSS JOIN (VALUES
  ('A fazer', 'a fazer', 'NEUTRAL', 'NOT_STARTED', 0),
  ('Em andamento', 'em andamento', 'INFO', 'IN_PROGRESS', 1),
  ('Em revisão', 'em revisão', 'WARNING', 'IN_PROGRESS', 2),
  ('Concluído', 'concluído', 'SUCCESS', 'DONE', 3),
  ('Cancelado', 'cancelado', 'NEUTRAL', 'CANCELED', 4)
) AS d(name, name_key, color, category, position)
WHERE NOT EXISTS (SELECT 1 FROM "task_status" s WHERE s."projectId" = p."id");
INSERT INTO "task_list" ("id", "organizationId", "projectId", "name", "nameKey", "position", "createdById", "updatedAt")
SELECT gen_random_uuid()::text, p."organizationId", p."id", 'Geral', 'geral', 0, p."createdById", CURRENT_TIMESTAMP
FROM "project" p
WHERE NOT EXISTS (SELECT 1 FROM "task_list" l WHERE l."projectId" = p."id");
-- padrões: fim

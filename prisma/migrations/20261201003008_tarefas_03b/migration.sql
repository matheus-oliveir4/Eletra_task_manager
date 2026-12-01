-- CreateEnum
CREATE TYPE "DependencyKind" AS ENUM ('BLOCKS', 'RELATED');

-- CreateEnum
CREATE TYPE "DependencyEffect" AS ENUM ('ALERT', 'BLOCK_START', 'BLOCK_FINISH');

-- CreateEnum
CREATE TYPE "CustomFieldType" AS ENUM ('TEXT', 'NUMBER', 'DATE', 'SINGLE_SELECT', 'MULTI_SELECT', 'CHECKBOX');

-- CreateTable
CREATE TABLE "task_dependency" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "predecessorId" TEXT NOT NULL,
    "successorId" TEXT NOT NULL,
    "kind" "DependencyKind" NOT NULL,
    "effect" "DependencyEffect",
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_dependency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_label" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "color" "StatusColor" NOT NULL,
    "position" INTEGER NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_label_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_label_assignment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "labelId" TEXT NOT NULL,
    "addedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_label_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_field" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "type" "CustomFieldType" NOT NULL,
    "position" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "custom_field_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_field_option" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "labelKey" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "custom_field_option_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_field_value" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "textValue" TEXT,
    "numberValue" DECIMAL(18,4),
    "dateValue" DATE,
    "booleanValue" BOOLEAN,
    "optionIds" TEXT[],
    "updatedById" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_field_value_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "task_dependency_successorId_idx" ON "task_dependency"("successorId");

-- CreateIndex
CREATE INDEX "task_dependency_projectId_idx" ON "task_dependency"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "task_dependency_predecessorId_successorId_key" ON "task_dependency"("predecessorId", "successorId");

-- CreateIndex
CREATE INDEX "task_label_projectId_position_idx" ON "task_label"("projectId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "task_label_projectId_nameKey_key" ON "task_label"("projectId", "nameKey");

-- CreateIndex
CREATE INDEX "task_label_assignment_labelId_idx" ON "task_label_assignment"("labelId");

-- CreateIndex
CREATE UNIQUE INDEX "task_label_assignment_taskId_labelId_key" ON "task_label_assignment"("taskId", "labelId");

-- CreateIndex
CREATE INDEX "custom_field_projectId_position_idx" ON "custom_field"("projectId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "custom_field_projectId_nameKey_key" ON "custom_field"("projectId", "nameKey");

-- CreateIndex
CREATE INDEX "custom_field_option_fieldId_position_idx" ON "custom_field_option"("fieldId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "custom_field_option_fieldId_labelKey_key" ON "custom_field_option"("fieldId", "labelKey");

-- CreateIndex
CREATE INDEX "task_field_value_fieldId_idx" ON "task_field_value"("fieldId");

-- CreateIndex
CREATE UNIQUE INDEX "task_field_value_taskId_fieldId_key" ON "task_field_value"("taskId", "fieldId");

-- AddForeignKey
ALTER TABLE "task_dependency" ADD CONSTRAINT "task_dependency_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_dependency" ADD CONSTRAINT "task_dependency_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_dependency" ADD CONSTRAINT "task_dependency_predecessorId_fkey" FOREIGN KEY ("predecessorId") REFERENCES "task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_dependency" ADD CONSTRAINT "task_dependency_successorId_fkey" FOREIGN KEY ("successorId") REFERENCES "task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_dependency" ADD CONSTRAINT "task_dependency_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_label" ADD CONSTRAINT "task_label_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_label" ADD CONSTRAINT "task_label_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_label" ADD CONSTRAINT "task_label_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_label_assignment" ADD CONSTRAINT "task_label_assignment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_label_assignment" ADD CONSTRAINT "task_label_assignment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_label_assignment" ADD CONSTRAINT "task_label_assignment_labelId_fkey" FOREIGN KEY ("labelId") REFERENCES "task_label"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_label_assignment" ADD CONSTRAINT "task_label_assignment_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_field" ADD CONSTRAINT "custom_field_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_field" ADD CONSTRAINT "custom_field_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_field" ADD CONSTRAINT "custom_field_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_field_option" ADD CONSTRAINT "custom_field_option_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_field_option" ADD CONSTRAINT "custom_field_option_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "custom_field"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_field_value" ADD CONSTRAINT "task_field_value_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_field_value" ADD CONSTRAINT "task_field_value_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_field_value" ADD CONSTRAINT "task_field_value_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "custom_field"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_field_value" ADD CONSTRAINT "task_field_value_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECKs e índice do par (D20, D27)
ALTER TABLE "task_dependency" ADD CONSTRAINT "task_dependency_effect" CHECK (
  ("kind" = 'BLOCKS' AND "effect" IS NOT NULL) OR ("kind" = 'RELATED' AND "effect" IS NULL)
);
ALTER TABLE "task_dependency" ADD CONSTRAINT "task_dependency_distinct" CHECK ("predecessorId" <> "successorId");
CREATE UNIQUE INDEX "task_dependency_pair" ON "task_dependency" (
  LEAST("predecessorId", "successorId"), GREATEST("predecessorId", "successorId")
);
ALTER TABLE "task_field_value" ADD CONSTRAINT "task_field_value_one" CHECK (
  num_nonnulls("textValue", "numberValue", "dateValue", "booleanValue")
    + (CASE WHEN cardinality("optionIds") > 0 THEN 1 ELSE 0 END) = 1
);
ALTER TABLE "task_field_value" ADD CONSTRAINT "task_field_value_text" CHECK (
  "textValue" IS NULL OR char_length("textValue") BETWEEN 1 AND 1000
);

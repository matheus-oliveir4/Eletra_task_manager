-- AlterTable
ALTER TABLE "task" ADD COLUMN     "completedAt" TIMESTAMP(3);

-- Tarefas já concluídas (R7): a data em que entraram no status atual, pelo histórico; sem registro (criada nele),
-- a data de criação.
UPDATE "task" t
SET "completedAt" = COALESCE(
  (
    SELECT max(a."createdAt")
    FROM "audit_log" a
    WHERE a."entityType" = 'task'
      AND a."entityId" = t."id"
      AND a."action" = 'task.status'
      AND a."after" ->> 'statusId' = t."statusId"
  ),
  t."createdAt"
)
FROM "task_status" s
WHERE s."id" = t."statusId" AND s."category" = 'DONE';

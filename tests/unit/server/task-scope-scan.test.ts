import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/** Únicos arquivos que tocam os modelos de tarefa; neles, toda leitura passa pelo escopo (R5). */
const ALLOWED = new Set([
  "src/server/authz/task-access.ts",
  "src/server/tasks/workflow.ts",
  "src/server/tasks/queries.ts",
  "src/server/tasks/mutations.ts",
  "src/server/tasks/checklist.ts",
  // 03b
  "src/server/tasks/labels.ts",
  "src/server/tasks/fields.ts",
  "src/server/tasks/dependencies.ts",
  "src/server/tasks/duplicate.ts",
  "src/server/tasks/batch.ts",
  // 06a
  "src/server/sprints/shared.ts",
  "src/server/sprints/mutations.ts",
  "src/server/sprints/lifecycle.ts",
  "src/server/sprints/queries.ts",
]);

const MODELS =
  "task|taskStatus|taskList|taskCollaborator|checklistItem|taskDependency|taskLabel|taskLabelAssignment|customField|customFieldOption|taskFieldValue|sprint|sprintTask";
const TABLES =
  "task|task_status|task_list|task_collaborator|checklist_item|task_dependency|task_label|task_label_assignment|custom_field|custom_field_option|task_field_value|sprint|sprint_task";
const DELEGATE_METHODS =
  "findMany|findFirst|findFirstOrThrow|findUnique|findUniqueOrThrow|count|aggregate|groupBy|create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany";

const DIRECT = [
  new RegExp(`\\.(${MODELS})\\s*\\.\\s*(${DELEGATE_METHODS})\\b`),
  new RegExp(`\\[\\s*["'\`](${MODELS})["'\`]\\s*\\]`),
  new RegExp(`\\b(FROM|JOIN|UPDATE|INTO)\\s+"(${TABLES})"`, "i"),
];

const TASK_MODELS = [
  "Task",
  "TaskStatus",
  "TaskList",
  "TaskCollaborator",
  "ChecklistItem",
  "TaskDependency",
  "TaskLabel",
  "TaskLabelAssignment",
  "CustomField",
  "CustomFieldOption",
  "TaskFieldValue",
  "Sprint",
  "SprintTask",
];

/**
 * Nomes das relações-lista que levam aos modelos de tarefa, lidos do schema: uma relação nova entra na
 * varredura sem precisar lembrar de atualizar este teste.
 */
const RELATIONS = [
  ...new Set(
    [
      ...readFileSync("prisma/schema.prisma", "utf8").matchAll(
        /^\s+(\w+)\s+(\w+)\[\]/gm,
      ),
    ]
      .filter((match) => TASK_MODELS.includes(match[2]))
      .map((match) => match[1]),
  ),
];

/** Leitura de tarefas por relação a partir de outro modelo. */
const NESTED = new RegExp(`\\b(${RELATIONS.join("|")})\\s*:`);

const toPosix = (path: string) =>
  relative(process.cwd(), path).split(sep).join("/");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "generated") return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

const touchesDirectly = (source: string) =>
  DIRECT.some((pattern) => pattern.test(source));

describe("escopo de leitura de tarefas (R5)", () => {
  it("os padrões detectam os modelos de tarefa e ignoram os vizinhos", () => {
    expect(touchesDirectly("await db.task.findMany()")).toBe(true);
    expect(touchesDirectly("await tx.taskStatus.updateMany({})")).toBe(true);
    expect(touchesDirectly("await tx.checklistItem\n  .create()")).toBe(true);
    expect(touchesDirectly("await tx.sprintTask.create({})")).toBe(true);
    expect(touchesDirectly("await db.sprint.findMany()")).toBe(true);
    expect(touchesDirectly('db.$queryRaw`SELECT 1 FROM "sprint_task"`')).toBe(
      true,
    );
    expect(touchesDirectly('db["taskList"].findMany()')).toBe(true);
    expect(touchesDirectly('db.$queryRaw`SELECT * FROM "task_status"`')).toBe(
      true,
    );
    expect(touchesDirectly("await db.project.findMany()")).toBe(false);
    expect(touchesDirectly("<p>{row.task.title}</p>")).toBe(false);
    expect(NESTED.test("include: { subtasks: true }")).toBe(true);
    for (const relation of [
      "tasks",
      "assignedTasks",
      "taskCollaborators",
      "addedTaskCollaborators",
      "createdChecklistItems",
      "createdTaskLists",
      "archivedTaskLists",
      "taskStatuses",
      "successorLinks",
      "predecessorLinks",
      "labelAssignments",
      "fieldValues",
      "fieldOptions",
      "taskValues",
      "taskAssignments",
      "taskLabels",
      "customFields",
      "sprintLinks",
      "sprints",
    ])
      expect(NESTED.test(`include: { ${relation}: true }`)).toBe(true);
    expect(NESTED.test("const tasks = rows")).toBe(false);
  });

  it("só os arquivos autorizados acessam os modelos de tarefa", () => {
    const offenders = sourceFiles("src")
      .map(toPosix)
      .filter((path) => !ALLOWED.has(path))
      .filter((path) => touchesDirectly(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("leitura de tarefas por relação em src/server só nos arquivos autorizados", () => {
    const offenders = sourceFiles("src/server")
      .map(toPosix)
      .filter((path) => !ALLOWED.has(path))
      .filter((path) => NESTED.test(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("cada arquivo autorizado existe e ainda acessa os modelos de tarefa", () => {
    const stale = [...ALLOWED].filter((path) => {
      if (!existsSync(path)) return true;
      const source = readFileSync(path, "utf8");
      return !touchesDirectly(source) && !NESTED.test(source);
    });
    expect(stale).toEqual([]);
  });

  it("o escopo existe e é varrido", () => {
    expect(sourceFiles("src").map(toPosix)).toContain(
      "src/server/authz/task-access.ts",
    );
  });
});

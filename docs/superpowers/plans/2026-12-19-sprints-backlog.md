# Backlog e sprints (Tarefa 06a) — plano de implementação

> **Execução:** uma etapa por sessão, **sem subagentes** (pedido da pessoa em 2026-12-19), com revisão própria do
> diff, `superpowers:test-driven-development` e, nas Etapas 4 e 5, `frontend-design`. Passos em checkbox (`- [ ]`).
> Fechamento de cada etapa e regras de verificação: `AGENTS.md` (Parte 1, seção 2.6, e Parte 2, "Comandos").

**Objetivo:** backlog ordenável e sprints com ciclo de vida (Planejada, Em andamento, Encerrada, Cancelada), com
planejamento, início com linha de base e encerramento com conciliação, sem perder o histórico de participação.

**Especificação:** `docs/superpowers/specs/2026-12-19-sprints-backlog-design.md` (R1 a R7, critérios 1 a 16).
**Estado:** `docs/tarefas/06-sprints-backlog.md` (criado na Etapa 1).
**Regras de layout:** `AGENTS.md` L1 a L9; `docs/design/layout.md`; protótipo `docs/design/prototipos/`.

**Stack:** Next.js 16 (App Router), React 19, Prisma + PostgreSQL, Zod, Vitest, Playwright + axe, shadcn
(`radix-nova`), `sonner`.

**Ambiente (lições das tarefas anteriores):** rodar o Vitest com o diretório atual em `C:\` maiúsculo
(`cd "C:/eletra/Task_maganer"`); E2E exige o `npm run dev` da pessoa fechado; saída longa vai para arquivo
(`> /tmp/x.log 2>&1; echo EXIT=$?`) e leia só o resumo e os erros.

---

## Mapa de arquivos

| Arquivo | Papel |
|---|---|
| `prisma/schema.prisma` | `Sprint`, `SprintTask`, enums, `Task.backlogPosition` |
| `prisma/migrations/<data>_sprints_e_backlog/migration.sql` | tabelas, CHECKs e índice único parcial |
| `src/lib/sprints.ts` | puro: estados, transições, "vencida", marcadores do backlog, reordenação |
| `src/lib/dates.ts` | `localDateTimeToUtc` (data e hora no fuso da organização → `Date` UTC) |
| `src/lib/validation/sprint.ts` | Zod: criar, editar, planejar, reordenar, iniciar, encerrar, cancelar |
| `src/server/authz/policy.ts` | `sprint.view`, `sprint.create`, `sprint.plan`, `sprint.manage` |
| `src/server/sprints/shared.ts` | mensagens, `lockSprint`, `loadSprint` |
| `src/server/sprints/mutations.ts` | criar, editar, incluir, remover, reordenar o backlog |
| `src/server/sprints/lifecycle.ts` | iniciar, encerrar, cancelar |
| `src/server/sprints/queries.ts` | lista de sprints, página da sprint, backlog |
| `src/server/sprints/actions.ts` | Server Actions finas (`run()` como em `tasks/actions.ts`) |
| `src/server/tasks/queries.ts` | filtro e agrupamento por sprint (Etapa 5) |
| `tests/unit/lib/sprints.test.ts`, `tests/unit/server/policy-sprints.test.ts` | unitários |
| `tests/unit/server/task-scope-scan.test.ts` | cobre os modelos de sprint |
| `tests/integration/schema-sprints.test.ts` | CHECKs e índice parcial |
| `tests/integration/sprints-actions.test.ts`, `backlog-actions.test.ts`, `sprint-lifecycle-actions.test.ts` | ações |
| `tests/integration/helpers/fixtures.ts` | `createSprint`, `openSprintTask` |
| `src/components/sprints/*`, `src/app/(app)/projetos/[id]/{backlog,sprints}/**` | telas (Etapas 4 e 5) |
| `e2e/backlog.spec.ts`, `e2e/sprints.spec.ts` | ponta a ponta (Etapas 4 a 6) |

---

## Etapa 1 — Schema, migration local, política e varredura

### Task 1.1: documento de estado

**Files:** Create `docs/tarefas/06-sprints-backlog.md`.

- [ ] Criar o arquivo no formato de `docs/tarefas/05-lista-edicao-e-colunas.md`: título, link para a especificação
  e para este plano, "Como executar" (uma etapa por sessão, sem subagentes, TDD, testar só o que mudou),
  "Decisões" (D1 a D5 da especificação e A1 a A4 assumidas), "Estado" (Etapa 1 em andamento) e "Próximo passo".
- [ ] Commit: `docs: documento de estado da Tarefa 06a`.

### Task 1.2: schema e migration

**Files:** Modify `prisma/schema.prisma`; Create a migration; Test `tests/integration/schema-sprints.test.ts`.

- [ ] **Passo 1: escrever o teste que falha** (`tests/integration/schema-sprints.test.ts`). Copie `base()` e
  `taskData()` de `tests/integration/schema-tasks-03b.test.ts` e acrescente:

```ts
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
// ... imports e base()/taskData() copiados de schema-tasks-03b.test.ts

async function sprintOf(b: Awaited<ReturnType<typeof base>>, name: string) {
  return db.sprint.create({
    data: {
      organizationId: b.org.id,
      projectId: b.project.id,
      name,
      nameKey: name.toLowerCase(),
      ownerId: b.user.id,
      createdById: b.user.id,
      startsAt: new Date("2026-12-21T12:00:00Z"),
      endsAt: new Date("2026-12-28T12:00:00Z"),
    },
  });
}

describe("restrições do schema da 06a", () => {
  it("sprint: o fim precisa ser depois do início (sprint_period)", async () => {
    const b = await base();
    await expect(
      db.sprint.create({
        data: {
          organizationId: b.org.id,
          projectId: b.project.id,
          name: "S",
          nameKey: "s",
          ownerId: b.user.id,
          createdById: b.user.id,
          startsAt: new Date("2026-12-28T12:00:00Z"),
          endsAt: new Date("2026-12-21T12:00:00Z"),
        },
      }),
    ).rejects.toThrow(/sprint_period/);
  });

  it("sprint: nome único por projeto, sem diferenciar maiúsculas (nameKey)", async () => {
    const b = await base();
    await sprintOf(b, "Sprint 1");
    await expect(sprintOf(b, "Sprint 1")).rejects.toThrow(/Unique/);
  });

  it("participação: aberta sem resultado, fechada com resultado (sprint_task_outcome)", async () => {
    const b = await base();
    const sprint = await sprintOf(b, "S1");
    const task = await db.task.create({ data: taskData(b, 1) });
    const link = {
      organizationId: b.org.id,
      sprintId: sprint.id,
      taskId: task.id,
      addedById: b.user.id,
    };
    await expect(
      db.sprintTask.create({ data: { ...link, outcome: "RETURNED" } }),
    ).rejects.toThrow(/sprint_task_outcome/);
    await expect(
      db.sprintTask.create({ data: { ...link, removedAt: new Date() } }),
    ).rejects.toThrow(/sprint_task_outcome/);
  });

  it("uma participação aberta por tarefa (sprint_task_one_open), mas o histórico fechado é livre", async () => {
    const b = await base();
    const s1 = await sprintOf(b, "S1");
    const s2 = await sprintOf(b, "S2");
    const task = await db.task.create({ data: taskData(b, 1) });
    const open = (sprintId: string) => ({
      organizationId: b.org.id,
      sprintId,
      taskId: task.id,
      addedById: b.user.id,
    });
    await db.sprintTask.create({
      data: { ...open(s1.id), removedAt: new Date(), outcome: "RETURNED" },
    });
    await db.sprintTask.create({ data: open(s1.id) });
    await expect(db.sprintTask.create({ data: open(s2.id) })).rejects.toThrow(
      /Unique/,
    );
  });

  it("backlogPosition só em tarefa principal (task_backlog_root)", async () => {
    const b = await base();
    const parent = await db.task.create({ data: taskData(b, 1) });
    await expect(
      db.task.create({
        data: {
          ...taskData(b, 2),
          listId: null,
          parentId: parent.id,
          depth: 1,
          backlogPosition: 1,
        },
      }),
    ).rejects.toThrow(/task_backlog_root/);
  });
});
```

- [ ] **Passo 2: rodar e ver falhar** — `npx vitest run tests/integration/schema-sprints.test.ts` (falha: modelo
  `sprint` não existe).
- [ ] **Passo 3: schema.** Em `prisma/schema.prisma`, acrescentar (depois de `TaskFieldValue`):

```prisma
enum SprintStatus {
  PLANNED
  ACTIVE
  CLOSED
  CANCELED
}

enum SprintOutcome {
  COMPLETED
  RETURNED
  TRANSFERRED
  CANCELED
}

model Sprint {
  id             String       @id @default(cuid())
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id])
  projectId      String
  project        Project      @relation(fields: [projectId], references: [id], onDelete: Restrict)
  name           String
  nameKey        String
  goal           String?
  description    String?
  ownerId        String
  owner          User         @relation("SprintOwner", fields: [ownerId], references: [id], onDelete: Restrict)
  startsAt       DateTime
  endsAt         DateTime
  status         SprintStatus @default(PLANNED)
  startedAt      DateTime?
  closedAt       DateTime?
  closedById     String?
  closedBy       User?        @relation("SprintClosedBy", fields: [closedById], references: [id], onDelete: Restrict)
  canceledAt     DateTime?
  canceledById   String?
  canceledBy     User?        @relation("SprintCanceledBy", fields: [canceledById], references: [id], onDelete: Restrict)
  summary        String?
  version        Int          @default(1)
  createdById    String
  createdBy      User         @relation("SprintCreatedBy", fields: [createdById], references: [id], onDelete: Restrict)
  createdAt      DateTime     @default(now())
  updatedAt      DateTime     @updatedAt
  tasks          SprintTask[]

  @@unique([projectId, nameKey])
  @@index([projectId, status])
  @@map("sprint")
}

model SprintTask {
  id                      String         @id @default(cuid())
  organizationId          String
  organization            Organization   @relation(fields: [organizationId], references: [id])
  sprintId                String
  sprint                  Sprint         @relation(fields: [sprintId], references: [id], onDelete: Restrict)
  taskId                  String
  task                    Task           @relation(fields: [taskId], references: [id], onDelete: Restrict)
  addedAt                 DateTime       @default(now())
  addedById               String
  addedBy                 User           @relation("SprintTaskAddedBy", fields: [addedById], references: [id], onDelete: Restrict)
  removedAt               DateTime?
  removedById             String?
  removedBy               User?          @relation("SprintTaskRemovedBy", fields: [removedById], references: [id], onDelete: Restrict)
  outcome                 SprintOutcome?
  baselineSet             Boolean        @default(false)
  baselineEstimateMinutes Int?

  @@index([sprintId, removedAt])
  @@index([taskId])
  @@map("sprint_task")
}
```

  Em `Task`, acrescentar `backlogPosition Int?`, `sprintLinks SprintTask[]` e `@@index([projectId, backlogPosition])`.
  Rodar `npx prisma format` (completa as relações inversas em `Organization`, `Project` e `User`) e conferir o
  diff: só relações novas.
- [ ] **Passo 4: migration** — `npx prisma migrate dev --create-only --name sprints_e_backlog`. Abrir o SQL gerado
  e acrescentar no fim (as CHECKs e o índice parcial o Prisma não gera):

```sql
-- CHECKs e índice parcial (R1)
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_period" CHECK ("endsAt" > "startsAt");
ALTER TABLE "sprint_task" ADD CONSTRAINT "sprint_task_outcome" CHECK (("removedAt" IS NULL) = ("outcome" IS NULL));
ALTER TABLE "task" ADD CONSTRAINT "task_backlog_root" CHECK ("backlogPosition" IS NULL OR "parentId" IS NULL);
CREATE UNIQUE INDEX "sprint_task_one_open" ON "sprint_task"("taskId") WHERE ("removedAt" IS NULL);
```

  Aplicar: `npx prisma migrate dev` (só local, `eletra_dev`) e `npx prisma generate`. **Nunca** em `eletra_hml`
  nesta etapa.
- [ ] **Passo 5: rodar o teste** — `npx vitest run tests/integration/schema-sprints.test.ts` (passa).
- [ ] **Passo 6: commit** — `git add prisma tests/integration/schema-sprints.test.ts` e
  `feat: schema de sprints e posição no backlog (migration local)`.

### Task 1.3: política `sprint.*`

**Files:** Modify `src/server/authz/policy.ts`; Test `tests/unit/server/policy-sprints.test.ts`.

- [ ] **Passo 1: teste** (mesmo estilo de `policy-tasks.test.ts`):

```ts
import { describe, expect, it } from "vitest";
import type { PermissionLevel } from "@/lib/permission-levels";
import { can, type Actor, type SprintTarget } from "@/server/authz/policy";

const member: Actor = { id: "a", role: "MEMBER", status: "ACTIVE", organizationId: "org" };
const target = (
  level: PermissionLevel | null,
  extra: Partial<SprintTarget> = {},
): SprintTarget => ({
  permission: level ? { level, finance: false } : null,
  archived: false,
  isOwner: false,
  ...extra,
});

describe("política de sprint", () => {
  it("ver exige VIEW e vale em projeto arquivado", () => {
    expect(can(member, "sprint.view", target("VIEW"))).toBe(true);
    expect(can(member, "sprint.view", target("VIEW", { archived: true }))).toBe(true);
    expect(can(member, "sprint.view", target(null))).toBe(false);
  });
  it("criar e planejar exigem EDIT e não valem em projeto arquivado", () => {
    for (const action of ["sprint.create", "sprint.plan"] as const) {
      expect(can(member, action, target("COMMENT"))).toBe(false);
      expect(can(member, action, target("EDIT"))).toBe(true);
      expect(can(member, action, target("EDIT", { archived: true }))).toBe(false);
    }
  });
  it("gerir: ADMIN, ou a pessoa responsável com EDIT; EDIT sozinho não", () => {
    expect(can(member, "sprint.manage", target("EDIT"))).toBe(false);
    expect(can(member, "sprint.manage", target("EDIT", { isOwner: true }))).toBe(true);
    expect(can(member, "sprint.manage", target("VIEW", { isOwner: true }))).toBe(false);
    expect(can(member, "sprint.manage", target("ADMIN"))).toBe(true);
    expect(can(member, "sprint.manage", target("ADMIN", { archived: true }))).toBe(false);
  });
  it("usuário inativo nunca pode", () => {
    expect(can({ ...member, status: "DISABLED" }, "sprint.view", target("ADMIN"))).toBe(false);
  });
});
```

- [ ] **Passo 2:** rodar e ver falhar (tipos e ações não existem).
- [ ] **Passo 3: implementar** em `policy.ts`: depois de `TaskTarget`, acrescentar

```ts
export type SprintAction =
  | "sprint.view"
  | "sprint.create"
  | "sprint.plan"
  | "sprint.manage";

/** `isOwner` = o ator é a pessoa responsável pela sprint (D3); em `create` e `plan` não pesa. */
export type SprintTarget = ProjectTarget & { isOwner: boolean };
```

  em `CanArgs`: `| [action: SprintAction, target: SprintTarget]`; a função e o `case`:

```ts
function canOnSprint(action: SprintAction, target: SprintTarget): boolean {
  const { permission, archived } = target;
  if (!permission) return false;
  if (action === "sprint.view") return hasLevel(permission.level, "VIEW");
  if (archived) return false;
  if (action === "sprint.manage")
    return (
      hasLevel(permission.level, "ADMIN") ||
      (target.isOwner && hasLevel(permission.level, "EDIT"))
    );
  return hasLevel(permission.level, "EDIT");
}
```

  e em `can`: `case "sprint.view": case "sprint.create": case "sprint.plan": case "sprint.manage": return canOnSprint(action, target);`
  (antes do `default`). Conferir o status do usuário: o `can` já devolve falso quando `actor.status !== "ACTIVE"`.
- [ ] **Passo 4:** `npx vitest run tests/unit/server/policy-sprints.test.ts tests/unit/server/policy-tasks.test.ts`.
- [ ] **Passo 5: commit** — `feat: ações sprint.* na política central`.

### Task 1.4: varredura de escopo e fixtures

**Files:** Modify `tests/unit/server/task-scope-scan.test.ts`, `tests/integration/helpers/fixtures.ts`.

- [ ] **Passo 1:** em `task-scope-scan.test.ts`: acrescentar `sprint|sprintTask` em `MODELS`,
  `sprint|sprint_task` em `TABLES`, `"Sprint"` e `"SprintTask"` em `TASK_MODELS` (as relações `tasks`/`sprintLinks`
  entram sozinhas, lidas do schema). **Os caminhos de `src/server/sprints/` não entram em `ALLOWED` nesta
  etapa:** o teste "cada arquivo autorizado existe" falharia. Cada arquivo entra na lista na etapa em que nasce
  (`shared.ts`, `mutations.ts` e `queries.ts` na Etapa 2; `lifecycle.ts` na Etapa 3). Acrescentar um caso aos
  testes dos padrões:
  `expect(touchesDirectly("await tx.sprintTask.create({})")).toBe(true)`.
- [ ] **Passo 2:** em `fixtures.ts`, acrescentar:

```ts
export async function createSprint(options: {
  organizationId: string;
  projectId: string;
  ownerId: string;
  name?: string;
  status?: "PLANNED" | "ACTIVE" | "CLOSED" | "CANCELED";
  startsAt?: Date;
  endsAt?: Date;
}) {
  sequence += 1;
  const name = options.name ?? `Sprint ${sequence}`;
  return db.sprint.create({
    data: {
      organizationId: options.organizationId,
      projectId: options.projectId,
      name,
      nameKey: name.toLocaleLowerCase("pt-BR"),
      ownerId: options.ownerId,
      createdById: options.ownerId,
      status: options.status ?? "PLANNED",
      startedAt: options.status === "ACTIVE" ? new Date() : null,
      startsAt: options.startsAt ?? new Date("2026-12-21T12:00:00Z"),
      endsAt: options.endsAt ?? new Date("2026-12-28T12:00:00Z"),
    },
  });
}

/** Participação aberta (a tarefa "está na sprint"). */
export async function openSprintTask(options: {
  organizationId: string;
  sprintId: string;
  taskId: string;
  addedById: string;
}) {
  return db.sprintTask.create({ data: options });
}
```

- [ ] **Passo 3:** `npx vitest run tests/unit/server/task-scope-scan.test.ts`.
- [ ] **Passo 4: fechamento da etapa:** `npm run lint`, `npm run typecheck`, `npm run format:check`,
  `npm run build` e os testes das Tasks 1.2 a 1.4. Push em `homologacao`, CI verde, atualizar o documento de
  estado, parar e perguntar se segue.

---

## Etapa 2 — Servidor: sprints, planejamento e backlog

### Task 2.1: módulo puro `src/lib/sprints.ts`

**Files:** Create `src/lib/sprints.ts`; Test `tests/unit/lib/sprints.test.ts`.

- [ ] **Passo 1: teste**

```ts
import { describe, expect, it } from "vitest";
import {
  backlogFlags,
  canTransition,
  isSprintEditable,
  isSprintOverdue,
  moveInOrder,
} from "@/lib/sprints";

describe("estados da sprint", () => {
  it("só as transições do contrato", () => {
    expect(canTransition("PLANNED", "ACTIVE")).toBe(true);
    expect(canTransition("PLANNED", "CANCELED")).toBe(true);
    expect(canTransition("ACTIVE", "CLOSED")).toBe(true);
    expect(canTransition("ACTIVE", "CANCELED")).toBe(true);
    expect(canTransition("PLANNED", "CLOSED")).toBe(false);
    expect(canTransition("CLOSED", "ACTIVE")).toBe(false);
    expect(canTransition("CANCELED", "PLANNED")).toBe(false);
  });
  it("editável só Planejada e Em andamento", () => {
    expect(isSprintEditable("PLANNED")).toBe(true);
    expect(isSprintEditable("ACTIVE")).toBe(true);
    expect(isSprintEditable("CLOSED")).toBe(false);
    expect(isSprintEditable("CANCELED")).toBe(false);
  });
  it("vencida só Em andamento com o fim no passado (R1)", () => {
    const endsAt = new Date("2026-12-28T12:00:00Z");
    const after = new Date("2026-12-28T12:00:01Z");
    expect(isSprintOverdue({ status: "ACTIVE", endsAt }, after)).toBe(true);
    expect(isSprintOverdue({ status: "ACTIVE", endsAt }, endsAt)).toBe(false);
    expect(isSprintOverdue({ status: "PLANNED", endsAt }, after)).toBe(false);
    expect(isSprintOverdue({ status: "CLOSED", endsAt }, after)).toBe(false);
  });
});

describe("marcadores do backlog (A2, A3)", () => {
  it("sem responsável, sem estimativa e sem descrição", () => {
    expect(backlogFlags({ assigneeId: null, estimateMinutes: null, description: null })).toEqual({
      noAssignee: true, noEstimate: true, noDescription: true,
    });
    expect(backlogFlags({ assigneeId: "u", estimateMinutes: 0, description: "  " })).toEqual({
      noAssignee: false, noEstimate: false, noDescription: true,
    });
    expect(backlogFlags({ assigneeId: "u", estimateMinutes: 60, description: "Texto" })).toEqual({
      noAssignee: false, noEstimate: false, noDescription: false,
    });
  });
});

describe("moveInOrder", () => {
  const ids = ["a", "b", "c", "d"];
  it("sobe, desce e vai ao topo", () => {
    expect(moveInOrder(ids, "c", "up")).toEqual(["a", "c", "b", "d"]);
    expect(moveInOrder(ids, "b", "down")).toEqual(["a", "c", "b", "d"]);
    expect(moveInOrder(ids, "d", "top")).toEqual(["d", "a", "b", "c"]);
  });
  it("nos extremos não muda; id desconhecido não muda", () => {
    expect(moveInOrder(ids, "a", "up")).toEqual(ids);
    expect(moveInOrder(ids, "d", "down")).toEqual(ids);
    expect(moveInOrder(ids, "x", "top")).toEqual(ids);
  });
});
```

- [ ] **Passo 2:** rodar e ver falhar.
- [ ] **Passo 3: implementar** (`src/lib/sprints.ts`):

```ts
export const SPRINT_STATUSES = ["PLANNED", "ACTIVE", "CLOSED", "CANCELED"] as const;
export type SprintStatus = (typeof SPRINT_STATUSES)[number];

export const SPRINT_STATUS_LABELS: Record<SprintStatus, string> = {
  PLANNED: "Planejada",
  ACTIVE: "Em andamento",
  CLOSED: "Encerrada",
  CANCELED: "Cancelada",
};

export const SPRINT_OUTCOME_LABELS = {
  COMPLETED: "Concluída",
  RETURNED: "Voltou ao backlog",
  TRANSFERRED: "Transferida",
  CANCELED: "Cancelada",
} as const;
export type SprintOutcome = keyof typeof SPRINT_OUTCOME_LABELS;

const TRANSITIONS: Record<SprintStatus, readonly SprintStatus[]> = {
  PLANNED: ["ACTIVE", "CANCELED"],
  ACTIVE: ["CLOSED", "CANCELED"],
  CLOSED: [],
  CANCELED: [],
};

export const canTransition = (from: SprintStatus, to: SprintStatus) =>
  TRANSITIONS[from].includes(to);

export const isSprintEditable = (status: SprintStatus) =>
  status === "PLANNED" || status === "ACTIVE";

/** "Vencida" é calculada, nunca gravada. O instante independe do fuso; o fuso só entra na exibição. */
export function isSprintOverdue(
  sprint: { status: SprintStatus; endsAt: Date },
  now: Date,
): boolean {
  return sprint.status === "ACTIVE" && sprint.endsAt.getTime() < now.getTime();
}

export type BacklogFlags = {
  noAssignee: boolean;
  noEstimate: boolean;
  noDescription: boolean;
};

export function backlogFlags(task: {
  assigneeId: string | null;
  estimateMinutes: number | null;
  description: string | null;
}): BacklogFlags {
  return {
    noAssignee: task.assigneeId === null,
    noEstimate: task.estimateMinutes === null,
    noDescription: !task.description || task.description.trim() === "",
  };
}

export type BacklogMove = "up" | "down" | "top";

/** Nova ordem depois de mover `id`; sem efeito nos extremos ou com id desconhecido. */
export function moveInOrder(ids: string[], id: string, move: BacklogMove): string[] {
  const index = ids.indexOf(id);
  if (index < 0) return ids;
  const next = [...ids];
  if (move === "top") {
    if (index === 0) return ids;
    next.splice(index, 1);
    next.unshift(id);
    return next;
  }
  const target = move === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= ids.length) return ids;
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
```

- [ ] **Passo 4:** `npx vitest run tests/unit/lib/sprints.test.ts` (passa). Commit
  `feat: regras puras de sprint e backlog`.

### Task 2.2: data e hora no fuso da organização

**Files:** Modify `src/lib/dates.ts`; Test `tests/unit/lib/dates.test.ts` (acrescentar; se o arquivo não existir,
criá-lo).

- [ ] **Passo 1: teste**

```ts
import { localDateTimeToUtc } from "@/lib/dates";

it("converte data e hora locais do fuso em instante UTC", () => {
  expect(localDateTimeToUtc("2026-12-21T09:30", "America/Sao_Paulo").toISOString()).toBe(
    "2026-12-21T12:30:00.000Z",
  );
  expect(localDateTimeToUtc("2026-12-21T09:30", "UTC").toISOString()).toBe(
    "2026-12-21T09:30:00.000Z",
  );
});
```

- [ ] **Passo 2: implementar** em `dates.ts` (usa `timeZoneOffsetMinutes` já existente; duas passadas cobrem a
  mudança de horário de verão):

```ts
/** "AAAA-MM-DDTHH:mm" no fuso informado → `Date` (instante). */
export function localDateTimeToUtc(local: string, timeZone: string): Date {
  const asUtc = Date.parse(`${local}:00Z`);
  let guess = new Date(asUtc);
  for (let pass = 0; pass < 2; pass += 1)
    guess = new Date(asUtc - timeZoneOffsetMinutes(timeZone, guess) * 60_000);
  return guess;
}
```

- [ ] **Passo 3:** rodar o teste; commit `feat: data e hora local do fuso da organização para UTC`.

### Task 2.3: validação Zod

**Files:** Create `src/lib/validation/sprint.ts`; Test `tests/unit/lib/sprint-validation.test.ts`.

- [ ] **Passo 1: teste** — casos: nome vazio e maior que 80 recusados; `startsAt` fora do formato
  `AAAA-MM-DDTHH:mm` recusado; `taskIds` vazio recusado e acima de 100 recusado; `move` fora de `up|down|top`
  recusado; `confirmLate` ausente vira `false`; `decisions` malformada recusada (código no passo 3).
- [ ] **Passo 2:** rodar e ver falhar.
- [ ] **Passo 3: implementar**

```ts
import { z } from "zod";
import { idSchema, optionalDescriptionSchema, versionSchema } from "@/lib/validation/common";
import { idListSchema } from "@/lib/validation/workflow";

const sprintName = z
  .string()
  .trim()
  .min(1, "Informe o nome da sprint.")
  .max(80, "O nome deve ter no máximo 80 caracteres.");

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Informe data e hora válidas.");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .optional()
    .transform((value) => (value ? value : null));

export const createSprintSchema = z.object({
  projectId: idSchema,
  name: sprintName,
  goal: optionalText(500),
  description: optionalDescriptionSchema,
  ownerId: idSchema,
  startsAt: localDateTime,
  endsAt: localDateTime,
});
export type CreateSprintInput = z.infer<typeof createSprintSchema>;

export const updateSprintSchema = createSprintSchema
  .omit({ projectId: true })
  .extend({ sprintId: idSchema, version: versionSchema });
export type UpdateSprintInput = z.infer<typeof updateSprintSchema>;

export const planTasksSchema = z.object({
  sprintId: idSchema,
  taskIds: idListSchema,
});
export type PlanTasksInput = z.infer<typeof planTasksSchema>;

export const reorderBacklogSchema = z.object({
  projectId: idSchema,
  taskId: idSchema,
  move: z.enum(["up", "down", "top"], "Movimento inválido."),
});
export type ReorderBacklogInput = z.infer<typeof reorderBacklogSchema>;

export const startSprintSchema = z.object({
  sprintId: idSchema,
  version: versionSchema,
  confirmLate: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});
export type StartSprintInput = z.infer<typeof startSprintSchema>;

/** `decisions`: "taskId:RETURN" ou "taskId:TRANSFER:sprintId", separados por vírgula. */
const decisionSchema = z
  .string()
  .transform((entry) => entry.split(":"))
  .pipe(
    z.union([
      z.tuple([idSchema, z.literal("RETURN")]).transform(([taskId]) => ({ taskId, kind: "RETURN" as const })),
      z
        .tuple([idSchema, z.literal("TRANSFER"), idSchema])
        .transform(([taskId, , sprintId]) => ({ taskId, kind: "TRANSFER" as const, sprintId })),
    ]),
  );

const decisionsSchema = z
  .string()
  .optional()
  .transform((value) => (value ?? "").split(",").map((part) => part.trim()).filter(Boolean))
  .pipe(z.array(decisionSchema).max(500));

export const closeSprintSchema = z.object({
  sprintId: idSchema,
  version: versionSchema,
  summary: z.string().trim().min(1, "Escreva o resumo do ciclo.").max(2000, "Use no máximo 2000 caracteres."),
  decisions: decisionsSchema,
});
export type CloseSprintInput = z.infer<typeof closeSprintSchema>;

export const cancelSprintSchema = z.object({
  sprintId: idSchema,
  version: versionSchema,
  summary: optionalText(2000),
  decisions: decisionsSchema,
});
export type CancelSprintInput = z.infer<typeof cancelSprintSchema>;
```

  (`idListSchema` já limita a 1..MAX itens; se o limite global for menor que 100, usar o do projeto e ajustar o
  teste. Conferir antes de escrever o teste do limite.)
- [ ] **Passo 4:** rodar; commit `feat: validação Zod de sprint e backlog`.

### Task 2.4: serviços de sprint e backlog

**Files:** Create `src/server/sprints/shared.ts`, `mutations.ts`, `queries.ts`; Test
`tests/integration/sprints-actions.test.ts` e `backlog-actions.test.ts` (escritos na Task 2.5, contra as
actions; esta task deixa só os serviços compilando, conferido com `npm run typecheck`).

- [ ] **Passo 0:** acrescentar `src/server/sprints/shared.ts`, `mutations.ts` e `queries.ts` à lista `ALLOWED` de
  `tests/unit/server/task-scope-scan.test.ts` à medida que cada arquivo é criado.
- [ ] **Passo 1: `shared.ts`**

```ts
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getProjectAccess, lockProjectRow } from "@/server/authz/project-access";
import type { Actor, SprintTarget } from "@/server/authz/policy";
import { db } from "@/server/db";
import { DomainError } from "@/server/errors";
import { PROJECT_ARCHIVED_MESSAGE, invalidState, notFound } from "@/server/tasks/shared";

export const SPRINT_CLOSED_MESSAGE = "Esta sprint já foi encerrada ou cancelada.";
export const TASK_IN_OTHER_SPRINT = "Esta tarefa já está em outra sprint.";
export const TASK_NOT_PLANNABLE =
  "Só tarefas principais abertas e sem sprint entram numa sprint.";
export const SPRINT_NAME_TAKEN = "Já existe uma sprint com este nome no projeto.";
export const SPRINT_PERIOD_INVALID = "O fim precisa ser depois do início.";

export const fieldError = (field: string, message: string) =>
  new DomainError("INVALID_STATE", message, { field });

export type SprintRef = { id: string; projectId: string };

/** Sprint da organização do ator, com a permissão dele no projeto. Sem acesso: NOT_FOUND. */
export async function loadSprint(actor: Actor, sprintId: string) {
  const sprint = await db.sprint.findFirst({
    where: { id: sprintId, organizationId: actor.organizationId },
  });
  if (!sprint) throw notFound();
  const { project, permission } = await getProjectAccess(actor, sprint.projectId);
  const target: SprintTarget = {
    permission,
    archived: Boolean(project.archivedAt),
    isOwner: sprint.ownerId === actor.id,
  };
  return { sprint, project, target };
}

/**
 * Trava a sprint (FOR NO KEY UPDATE) até o fim da transação, depois de travar o projeto (FOR SHARE), na
 * mesma ordem de `lockTask`. Quem trava várias sprints ou tarefas faz em ordem de id.
 */
export async function lockSprint(tx: Prisma.TransactionClient, sprintId: string) {
  const [row] = await tx.$queryRaw<{ projectId: string }[]>`
    SELECT "projectId" FROM "sprint" WHERE "id" = ${sprintId}`;
  if (!row) throw notFound();
  const project = await lockProjectRow(tx, row.projectId, "share");
  if (!project) throw notFound();
  if (project.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
  await tx.$queryRaw`SELECT "id" FROM "sprint" WHERE "id" = ${sprintId} FOR NO KEY UPDATE`;
}
```

- [ ] **Passo 2: `mutations.ts`** — cinco funções, todas `Sessão → authorize → transação → recordAudit`:

```ts
import "server-only";
import { localDateTimeToUtc } from "@/lib/dates";
import { moveInOrder } from "@/lib/sprints";
import { nameKey } from "@/lib/projects";
import type { CreateSprintInput, PlanTasksInput, ReorderBacklogInput, UpdateSprintInput } from "@/lib/validation/sprint";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import { getProjectAccess, lockProjectRow } from "@/server/authz/project-access";
import { lockTask } from "@/server/authz/task-access";
import { db } from "@/server/db";
import { DomainError } from "@/server/errors";
import {
  SPRINT_CLOSED_MESSAGE, SPRINT_NAME_TAKEN, SPRINT_PERIOD_INVALID, TASK_IN_OTHER_SPRINT,
  TASK_NOT_PLANNABLE, fieldError, loadSprint, lockSprint, type SprintRef,
} from "@/server/sprints/shared";
import { assertProjectMember } from "@/server/tasks/mutations";
import { PROJECT_ARCHIVED_MESSAGE, invalidState, isUniqueViolation, notFound } from "@/server/tasks/shared";

async function organizationZone(actor: Actor) {
  const org = await db.organization.findUniqueOrThrow({
    where: { id: actor.organizationId },
    select: { timezone: true },
  });
  return org.timezone;
}

function period(input: { startsAt: string; endsAt: string }, timeZone: string) {
  const startsAt = localDateTimeToUtc(input.startsAt, timeZone);
  const endsAt = localDateTimeToUtc(input.endsAt, timeZone);
  if (endsAt <= startsAt) throw fieldError("endsAt", SPRINT_PERIOD_INVALID);
  return { startsAt, endsAt };
}

export async function createSprint(actor: Actor, input: CreateSprintInput): Promise<SprintRef> {
  const { project, permission } = await getProjectAccess(actor, input.projectId);
  authorize(actor, "sprint.create", {
    permission, archived: Boolean(project.archivedAt), isOwner: false,
  });
  await assertProjectMember(project, input.ownerId, "ownerId");
  const dates = period(input, await organizationZone(actor));
  try {
    return await db.$transaction(async (tx) => {
      const locked = await lockProjectRow(tx, project.id, "share");
      if (!locked) throw notFound();
      if (locked.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
      const sprint = await tx.sprint.create({
        data: {
          organizationId: actor.organizationId,
          projectId: project.id,
          name: input.name,
          nameKey: nameKey(input.name),
          goal: input.goal,
          description: input.description,
          ownerId: input.ownerId,
          createdById: actor.id,
          ...dates,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId, actorId: actor.id,
        action: "sprint.create", entityType: "sprint", entityId: sprint.id,
        after: { name: sprint.name, ownerId: sprint.ownerId, startsAt: dates.startsAt.toISOString(), endsAt: dates.endsAt.toISOString() },
      });
      return { id: sprint.id, projectId: project.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw fieldError("name", SPRINT_NAME_TAKEN);
    throw error;
  }
}

export async function updateSprint(actor: Actor, input: UpdateSprintInput): Promise<SprintRef> {
  const { sprint, project, target } = await loadSprint(actor, input.sprintId);
  authorize(actor, "sprint.manage", target);
  if (sprint.status === "CLOSED" || sprint.status === "CANCELED")
    throw invalidState(SPRINT_CLOSED_MESSAGE);
  if (input.ownerId !== sprint.ownerId)
    await assertProjectMember(project, input.ownerId, "ownerId");
  const dates = period(input, await organizationZone(actor));
  try {
    await db.$transaction(async (tx) => {
      await lockSprint(tx, sprint.id);
      const result = await tx.sprint.updateMany({
        where: { id: sprint.id, version: input.version, status: { in: ["PLANNED", "ACTIVE"] } },
        data: {
          name: input.name, nameKey: nameKey(input.name), goal: input.goal,
          description: input.description, ownerId: input.ownerId, ...dates,
          version: { increment: 1 },
        },
      });
      if (result.count === 0) throw await conflictError(tx, "sprint", sprint.id);
      await recordAudit(tx, {
        organizationId: actor.organizationId, actorId: actor.id,
        action: "sprint.update", entityType: "sprint", entityId: sprint.id,
        before: { name: sprint.name, ownerId: sprint.ownerId, startsAt: sprint.startsAt.toISOString(), endsAt: sprint.endsAt.toISOString() },
        after: { name: input.name, ownerId: input.ownerId, startsAt: dates.startsAt.toISOString(), endsAt: dates.endsAt.toISOString() },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw fieldError("name", SPRINT_NAME_TAKEN);
    throw error;
  }
  return { id: sprint.id, projectId: project.id };
}

/** Incluir (R3): só tarefa principal aberta, do projeto da sprint e sem participação aberta. */
export async function addTasksToSprint(actor: Actor, input: PlanTasksInput): Promise<SprintRef> {
  const { sprint, target } = await loadSprint(actor, input.sprintId);
  authorize(actor, "sprint.plan", target);
  if (sprint.status === "CLOSED" || sprint.status === "CANCELED")
    throw invalidState(SPRINT_CLOSED_MESSAGE);
  const taskIds = [...new Set(input.taskIds)].sort();
  try {
    await db.$transaction(async (tx) => {
      await lockSprint(tx, sprint.id);
      const fresh = await tx.sprint.findUniqueOrThrow({ where: { id: sprint.id }, select: { status: true } });
      if (fresh.status === "CLOSED" || fresh.status === "CANCELED")
        throw invalidState(SPRINT_CLOSED_MESSAGE);
      for (const taskId of taskIds) await lockTask(tx, taskId);
      const tasks = await tx.task.findMany({
        where: { id: { in: taskIds }, organizationId: actor.organizationId },
        select: {
          id: true, projectId: true, parentId: true, archivedAt: true, number: true,
          status: { select: { category: true } },
          sprintLinks: { where: { removedAt: null }, select: { id: true } },
        },
      });
      if (tasks.length !== taskIds.length) throw notFound();
      for (const task of tasks) {
        if (task.projectId !== sprint.projectId || task.parentId !== null || task.archivedAt ||
            task.status.category === "DONE" || task.status.category === "CANCELED")
          throw invalidState(TASK_NOT_PLANNABLE);
        if (task.sprintLinks.length > 0) throw invalidState(TASK_IN_OTHER_SPRINT);
      }
      await tx.sprintTask.createMany({
        data: taskIds.map((taskId) => ({
          organizationId: actor.organizationId, sprintId: sprint.id, taskId, addedById: actor.id,
        })),
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId, actorId: actor.id,
        action: "sprint.plan", entityType: "sprint", entityId: sprint.id,
        after: { added: tasks.map((task) => task.number).sort((a, b) => a - b), whileActive: fresh.status === "ACTIVE" },
      });
      for (const task of tasks)
        await recordAudit(tx, {
          organizationId: actor.organizationId, actorId: actor.id,
          action: "task.sprint", entityType: "task", entityId: task.id,
          after: { sprintId: sprint.id, sprintName: sprint.name, event: "added" },
        });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw invalidState(TASK_IN_OTHER_SPRINT);
    throw error;
  }
  return { id: sprint.id, projectId: sprint.projectId };
}

/** Remover (R3): fecha a participação com RETURNED; a tarefa volta ao backlog na posição que tinha. */
export async function removeTasksFromSprint(actor: Actor, input: PlanTasksInput): Promise<SprintRef> {
  const { sprint, target } = await loadSprint(actor, input.sprintId);
  authorize(actor, "sprint.plan", target);
  if (sprint.status === "CLOSED" || sprint.status === "CANCELED")
    throw invalidState(SPRINT_CLOSED_MESSAGE);
  const taskIds = [...new Set(input.taskIds)].sort();
  await db.$transaction(async (tx) => {
    await lockSprint(tx, sprint.id);
    for (const taskId of taskIds) await lockTask(tx, taskId);
    const result = await tx.sprintTask.updateMany({
      where: { sprintId: sprint.id, taskId: { in: taskIds }, removedAt: null },
      data: { removedAt: new Date(), removedById: actor.id, outcome: "RETURNED" },
    });
    if (result.count !== taskIds.length) throw notFound();
    await recordAudit(tx, {
      organizationId: actor.organizationId, actorId: actor.id,
      action: "sprint.unplan", entityType: "sprint", entityId: sprint.id,
      after: { removedTaskIds: taskIds },
    });
    for (const taskId of taskIds)
      await recordAudit(tx, {
        organizationId: actor.organizationId, actorId: actor.id,
        action: "task.sprint", entityType: "task", entityId: taskId,
        after: { sprintId: sprint.id, sprintName: sprint.name, event: "removed" },
      });
  });
  return { id: sprint.id, projectId: sprint.projectId };
}

/** Reordenar o backlog (R2): renumera tudo de 1 a n (a ordem exibida) e aplica o movimento. */
export async function reorderBacklog(actor: Actor, input: ReorderBacklogInput): Promise<{ projectId: string }> {
  const { project, permission } = await getProjectAccess(actor, input.projectId);
  authorize(actor, "sprint.plan", { permission, archived: Boolean(project.archivedAt), isOwner: false });
  await db.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, project.id, "update");
    if (!locked) throw notFound();
    if (locked.archivedAt) throw invalidState(PROJECT_ARCHIVED_MESSAGE);
    const rows = await tx.task.findMany({
      where: {
        projectId: project.id, parentId: null, archivedAt: null,
        status: { category: { in: ["NOT_STARTED", "IN_PROGRESS"] } },
        sprintLinks: { none: { removedAt: null } },
      },
      orderBy: [{ backlogPosition: { sort: "asc", nulls: "last" } }, { number: "asc" }],
      select: { id: true, backlogPosition: true },
    });
    const ids = rows.map((row) => row.id);
    if (!ids.includes(input.taskId)) throw notFound();
    const order = moveInOrder(ids, input.taskId, input.move);
    for (const [index, id] of order.entries()) {
      const position = index + 1;
      if (rows.find((row) => row.id === id)?.backlogPosition !== position)
        await tx.task.updateMany({ where: { id }, data: { backlogPosition: position } });
    }
  });
  return { projectId: project.id };
}
```

  Observação: `DomainError` importado só se for usado; remova do import o que sobrar (o lint avisa).
- [ ] **Passo 3: `queries.ts`** — `listSprints(actor, projectId)`, `getSprintPage(actor, sprintId)` e
  `listBacklog(actor, projectId, filters)`. Todas começam por `getProjectAccess` + `authorize(actor, "sprint.view", …)`;
  leem tarefas só com `visibleTasksWhere(actor)` junto. Contratos:

```ts
export type SprintRow = {
  id: string; name: string; status: SprintStatus; overdue: boolean;
  goal: string | null; startsAt: Date; endsAt: Date; timeZone: string;
  owner: { id: string; name: string };
  counts: { total: number; done: number };      // participações abertas; concluídas pela categoria DONE
  estimateMinutes: number | null;               // soma; null quando nenhuma tarefa tem estimativa
  version: number;
  can: { manage: boolean; plan: boolean };
};
export type BacklogRow = {
  id: string; number: number; title: string; priority: ProjectPriority;
  assignee: { id: string; name: string } | null; estimateMinutes: number | null;
  position: number | null; flags: BacklogFlags;
};
export type BacklogFilters = { assigneeId?: string | "none"; priority?: ProjectPriority; flag?: keyof BacklogFlags };
```

  `listBacklog`: mesmo `where` do `reorderBacklog` mais os filtros; `orderBy` igual; devolve também `can.plan`
  e as sprints Planejadas/Em andamento para o menu "Adicionar à sprint…". Soma da estimativa: ignora tarefas
  sem estimativa; se todas forem nulas, `null` (critério 14: "sem dados").
- [ ] **Passo 4:** `npm run typecheck` e `npm run lint`. Commit
  `feat: serviços de sprint e backlog (criar, editar, planejar, reordenar, consultas)`.

### Task 2.5: Server Actions e testes de integração

**Files:** Create `src/server/sprints/actions.ts`, `tests/integration/sprints-actions.test.ts`,
`tests/integration/backlog-actions.test.ts`.

- [ ] **Passo 1: `actions.ts`** — copie o `run()` de `src/server/tasks/actions.ts` (Sessão → Zod → serviço →
  `revalidatePath("/projetos/${projectId}", "layout")` → `FormState`), com o serviço devolvendo
  `{ projectId }`. Ações: `createSprintAction`, `updateSprintAction`, `addTasksToSprintAction`,
  `removeTasksFromSprintAction`, `reorderBacklogAction`. Mensagens de sucesso: "Sprint criada.", "Sprint salva.",
  "Tarefas incluídas na sprint.", "Tarefas devolvidas ao backlog.", "Ordem do backlog atualizada.".
- [ ] **Passo 2: testes** (estilo de `task-batch-actions.test.ts`: `vi.mock` de `requireUser` e `next/cache`,
  `world()` com gerente, editor (EDIT), leitora (VIEW), convidado (COMMENT), fora do projeto, dois projetos).
  Casos, cada um com a asserção no banco (`db.sprint`, `db.sprintTask`, `db.auditLog`):
  - criar: sucesso (linha, `nameKey`, fuso: `startsAt` em UTC = hora local + 3 h em `America/Sao_Paulo`, auditoria);
    nome repetido (mesmo com maiúsculas) → erro no campo `name`; fim antes do início → erro no campo `endsAt`;
    responsável sem acesso ao projeto → erro; VIEW e COMMENT → `FORBIDDEN_MESSAGE`; fora do projeto →
    `NOT_FOUND_MESSAGE`; projeto arquivado → mensagem de arquivado.
  - editar: só responsável, gerente e ADMIN (editor que não é responsável → FORBIDDEN); `version` velha → conflito;
    sprint Encerrada → recusa; auditoria traz o período antes e depois (R3).
  - incluir: sucesso tira a tarefa do backlog (`listBacklog`); subtarefa recusada; tarefa de outro projeto
    recusada; tarefa Concluída, Cancelada e arquivada recusadas; tarefa já em outra sprint →
    `TASK_IN_OTHER_SPRINT`; **corrida**: `Promise.allSettled` de duas ações incluindo a mesma tarefa em duas
    sprints → exatamente uma `fulfilled` com sucesso e uma com a mensagem, e uma só linha aberta no banco
    (critério 4); sprint Encerrada → recusa; sprint Em andamento aceita e a auditoria marca `whileActive`.
  - remover: fecha com `RETURNED`, a tarefa volta ao backlog **na mesma posição**; tarefa que não estava na sprint
    → NOT_FOUND.
  - reordenar: sobe, desce e topo conforme `moveInOrder`; posições ficam 1..n; tarefa fora do backlog →
    NOT_FOUND; VIEW → FORBIDDEN; a ordem persiste ao reler `listBacklog` (critério 2).
  - `listBacklog`: só principais abertas sem sprint e não arquivadas, marcadores corretos, filtros por
    responsável (inclui "none"), prioridade e marcador.
- [ ] **Passo 3:** `npx vitest run tests/integration/sprints-actions.test.ts tests/integration/backlog-actions.test.ts`
  e as `tests/unit/server/*scan*`. Commit `feat: Server Actions de sprint e backlog, com testes de integração`.
- [ ] **Passo 4: fechamento da etapa** (lint, typecheck, format:check, build, testes da etapa), push, CI verde,
  estado atualizado, parar.

---

## Etapa 3 — Servidor: iniciar, encerrar e cancelar

### Task 3.1: iniciar

**Files:** Create `src/server/sprints/lifecycle.ts`; Test `tests/integration/sprint-lifecycle-actions.test.ts`.

- [ ] **Passo 1: testes** — iniciar: só de Planejada (Em andamento/Encerrada → recusa); só `sprint.manage`
  (editor que não é responsável → FORBIDDEN; responsável com EDIT e gerente → ok); grava `startedAt`; cada
  participação aberta ganha `baselineSet = true` e `baselineEstimateMinutes` igual à estimativa da tarefa na hora
  (inclusive `null`); tarefa com vencimento depois do `endsAt` (no fuso da organização) sem `confirmLate` → recusa
  com a lista das tarefas (`DomainError` com `field: "confirmLate"` e a mensagem "N tarefa(s) vencem depois do fim da sprint…") e **nada
  gravado**; com `confirmLate: true` inicia e a auditoria `sprint.start` traz `lateTaskNumbers` (critério 6);
  `version` velha → conflito; tarefa incluída depois do início fica com `baselineSet = false` (critério 7).
- [ ] **Passo 2: implementar** `startSprint(actor, input)`:

```ts
export async function startSprint(actor: Actor, input: StartSprintInput): Promise<SprintRef> {
  const { sprint, target } = await loadSprint(actor, input.sprintId);
  authorize(actor, "sprint.manage", target);
  if (!canTransition(sprint.status, "ACTIVE"))
    throw invalidState("Só uma sprint planejada pode ser iniciada.");
  const timeZone = (await db.organization.findUniqueOrThrow({
    where: { id: actor.organizationId }, select: { timezone: true },
  })).timezone;
  const lastDay = todayInTimeZone(timeZone, sprint.endsAt);
  await db.$transaction(async (tx) => {
    await lockSprint(tx, sprint.id);
    const links = await tx.sprintTask.findMany({
      where: { sprintId: sprint.id, removedAt: null },
      select: { id: true, taskId: true, task: { select: { number: true, dueDate: true, estimateMinutes: true } } },
      orderBy: { taskId: "asc" },
    });
    for (const link of links) await lockTask(tx, link.taskId);
    const late = links.filter((link) => {
      const due = dateToDateOnly(link.task.dueDate);
      return due !== null && due > lastDay;
    });
    if (late.length > 0 && !input.confirmLate)
      throw fieldError(
        "confirmLate",
        `${late.length} tarefa(s) vencem depois do fim da sprint: ${late.map((l) => formatTaskNumber(l.task.number)).join(", ")}. Confirme para iniciar assim mesmo.`,
      );
    const result = await tx.sprint.updateMany({
      where: { id: sprint.id, version: input.version, status: "PLANNED" },
      data: { status: "ACTIVE", startedAt: new Date(), version: { increment: 1 } },
    });
    if (result.count === 0) throw await conflictError(tx, "sprint", sprint.id);
    for (const link of links)
      await tx.sprintTask.update({
        where: { id: link.id },
        data: { baselineSet: true, baselineEstimateMinutes: link.task.estimateMinutes },
      });
    await recordAudit(tx, {
      organizationId: actor.organizationId, actorId: actor.id,
      action: "sprint.start", entityType: "sprint", entityId: sprint.id,
      after: {
        taskCount: links.length,
        baselineEstimateMinutes: links.reduce((sum, l) => sum + (l.task.estimateMinutes ?? 0), 0),
        lateTaskNumbers: late.map((l) => l.task.number),
        lateConfirmed: late.length > 0,
      },
    });
  });
  return { id: sprint.id, projectId: sprint.projectId };
}
```

  Imports: `todayInTimeZone` e `formatTaskNumber` de `@/lib/tasks`, `dateToDateOnly` de `@/lib/dates`,
  `canTransition` de `@/lib/sprints`. (`todayInTimeZone(tz, instant)` devolve o dia do instante no fuso.)

### Task 3.2: encerrar e cancelar

- [ ] **Passo 1: testes** — encerrar: só de Em andamento; cancelar: de Planejada e Em andamento; só `manage`;
  resumo obrigatório ao encerrar (Zod) e opcional ao cancelar; tarefa Concluída fecha com `COMPLETED` e Cancelada
  com `CANCELED` sem decisão; pendência sem decisão → recusa e nada gravado (critério 9); decisão `RETURN` →
  `RETURNED` e a tarefa volta ao backlog (`listBacklog`); decisão `TRANSFER` → participação antiga `TRANSFERRED`,
  nova aberta na sprint de destino, **mesma tarefa** (`db.task.count` não muda), `baselineSet` falso na nova, a
  estimativa original continua na linha antiga; destino precisa ser Planejada, do mesmo projeto e diferente da
  atual (senão recusa); decisão para tarefa que não é pendente → recusa; **mudança durante a conciliação**: a
  tarefa é concluída entre a leitura da tela e o envio → o servidor relê, trata como `COMPLETED` e ignora a
  decisão sobrando sem erro, e uma tarefa que *deixou* de ser concluída e não tem decisão → recusa com a
  mensagem de refazer a decisão (critério 10); depois de encerrada/cancelada, `addTasksToSprintAction` e
  `updateSprintAction` recusam (critério 11); `version` velha → conflito; sprint arquivada pelo projeto →
  mensagem de arquivado. Cancelar sprint Planejada com tarefas: as decisões são as mesmas (voltar ou transferir).
- [ ] **Passo 2: implementar** `closeSprint` e `cancelSprint` sobre um núcleo comum
  `settleSprint(actor, { sprintId, version, summary, decisions, to: "CLOSED" | "CANCELED" })`:

```ts
async function settleSprint(actor: Actor, input: {
  sprintId: string; version: number; summary: string | null;
  decisions: Decision[]; to: "CLOSED" | "CANCELED";
}): Promise<SprintRef> {
  const { sprint, target } = await loadSprint(actor, input.sprintId);
  authorize(actor, "sprint.manage", target);
  if (!canTransition(sprint.status, input.to))
    throw invalidState(
      input.to === "CLOSED" ? "Só uma sprint em andamento pode ser encerrada." : SPRINT_CLOSED_MESSAGE,
    );
  const destinations = [...new Set(input.decisions.flatMap((d) => (d.kind === "TRANSFER" ? [d.sprintId] : [])))];
  await db.$transaction(async (tx) => {
    const lockOrder = [sprint.id, ...destinations].sort();
    for (const id of lockOrder) await lockSprint(tx, id);
    const links = await tx.sprintTask.findMany({
      where: { sprintId: sprint.id, removedAt: null },
      select: { id: true, taskId: true, task: { select: { number: true, status: { select: { category: true } } } } },
      orderBy: { taskId: "asc" },
    });
    for (const link of links) await lockTask(tx, link.taskId);
    // relê depois de travar: a categoria vale a de agora
    const fresh = await tx.task.findMany({
      where: { id: { in: links.map((l) => l.taskId) } },
      select: { id: true, status: { select: { category: true } } },
    });
    const category = new Map(fresh.map((t) => [t.id, t.status.category]));
    const targets = await tx.sprint.findMany({
      where: { id: { in: destinations } }, select: { id: true, projectId: true, status: true },
    });
    for (const d of input.decisions) {
      if (d.kind !== "TRANSFER") continue;
      const dest = targets.find((t) => t.id === d.sprintId);
      if (!dest || dest.projectId !== sprint.projectId || dest.status !== "PLANNED" || dest.id === sprint.id)
        throw invalidState("Transfira só para outra sprint planejada deste projeto.");
    }
    const decisionOf = new Map(input.decisions.map((d) => [d.taskId, d]));
    const now = new Date();
    const counts = { COMPLETED: 0, CANCELED: 0, RETURNED: 0, TRANSFERRED: 0 };
    let undecided = 0;
    for (const link of links) {
      const cat = category.get(link.taskId);
      const close = (outcome: SprintOutcome) =>
        tx.sprintTask.update({ where: { id: link.id }, data: { removedAt: now, removedById: actor.id, outcome } });
      if (cat === "DONE") { await close("COMPLETED"); counts.COMPLETED += 1; continue; }
      if (cat === "CANCELED") { await close("CANCELED"); counts.CANCELED += 1; continue; }
      const decision = decisionOf.get(link.taskId);
      if (!decision) { undecided += 1; continue; }
      if (decision.kind === "RETURN") { await close("RETURNED"); counts.RETURNED += 1; continue; }
      await close("TRANSFERRED");
      await tx.sprintTask.create({
        data: { organizationId: actor.organizationId, sprintId: decision.sprintId, taskId: link.taskId, addedById: actor.id },
      });
      counts.TRANSFERRED += 1;
    }
    if (undecided > 0)
      throw invalidState(`${undecided} pendência(s) sem decisão. Atualize a tela e decida cada uma.`);
    const result = await tx.sprint.updateMany({
      where: { id: sprint.id, version: input.version, status: sprint.status },
      data: {
        status: input.to, summary: input.summary, version: { increment: 1 },
        ...(input.to === "CLOSED"
          ? { closedAt: now, closedById: actor.id }
          : { canceledAt: now, canceledById: actor.id }),
      },
    });
    if (result.count === 0) throw await conflictError(tx, "sprint", sprint.id);
    await recordAudit(tx, {
      organizationId: actor.organizationId, actorId: actor.id,
      action: input.to === "CLOSED" ? "sprint.close" : "sprint.cancel",
      entityType: "sprint", entityId: sprint.id, after: counts,
    });
    for (const link of links)
      await recordAudit(tx, {
        organizationId: actor.organizationId, actorId: actor.id,
        action: "task.sprint", entityType: "task", entityId: link.taskId,
        after: { sprintId: sprint.id, sprintName: sprint.name, event: input.to === "CLOSED" ? "closed" : "canceled" },
      });
  });
  return { id: sprint.id, projectId: sprint.projectId };
}

export const closeSprint = (actor: Actor, input: CloseSprintInput) =>
  settleSprint(actor, { ...input, to: "CLOSED" });
export const cancelSprint = (actor: Actor, input: CancelSprintInput) =>
  settleSprint(actor, { ...input, to: "CANCELED" });
```

  `Decision` = o tipo de `CloseSprintInput["decisions"][number]`. Se a tarefa de uma decisão `TRANSFER` já tem
  participação aberta na sprint de destino, o índice parcial recusa (`isUniqueViolation` → `invalidState`
  "Esta tarefa já está em outra sprint."); capturar como em `addTasksToSprint`.
- [ ] **Passo 3: actions** em `actions.ts`: `startSprintAction`, `closeSprintAction`, `cancelSprintAction`
  (mensagens "Sprint iniciada.", "Sprint encerrada.", "Sprint cancelada."). A recusa por vencimento do
  `startSprint` já sai com `field: "confirmLate"` (Task 3.1): a tela da Etapa 5 distingue esse caso pelo campo e
  troca o botão por "Iniciar assim mesmo". O teste da Task 3.1 confere `field: "confirmLate"`.
- [ ] **Passo 4:** rodar `tests/integration/sprint-lifecycle-actions.test.ts` e os testes das etapas 1 e 2 (para
  garantir que nada quebrou). Commit `feat: iniciar, encerrar e cancelar sprint, com linha de base e conciliação`.
- [ ] **Passo 5: fechamento da etapa**; push; CI verde; estado atualizado; **pedir à pessoa a aplicação da
  migration em `eletra_hml`** (backup `pg_dump` antes, `migrate deploy` pelo túnel, `SELECT current_database()`
  antes de qualquer comando) **antes** da Etapa 4, para a validação no Preview. Só com aprovação explícita.

---

## Etapa 4 — Telas Backlog e Sprints (lista e diálogo)

**Antes de começar:** ler `AGENTS.md` (L1 a L9), `docs/design/layout.md`, o README dos protótipos e os vizinhos
que serão copiados: `src/app/(app)/projetos/[id]/tarefas/page.tsx` (leitura de `searchParams`, cabeçalho,
`PageContainer variant="trabalho"`), `src/components/tasks/task-toolbar.tsx`, `filter-chips.tsx`,
`quick-create.tsx` e o `new-column-dialog.tsx` (formulário num `Dialog` com `useFormReset` e `RadioGroup`).
Carregar a skill `frontend-design`. Conferir se existe um componente de navegação por abas do projeto
(`grep -rn "configuracoes" src/components`) e acrescentar Backlog e Sprints nele.

### Task 4.1: barra do projeto e rotas

**Files:** Modify o componente de navegação do projeto; Create `src/app/(app)/projetos/[id]/backlog/{page,loading,error}.tsx`,
`.../sprints/{page,loading,error}.tsx`.

- [ ] Testes de componente (Testing Library): a barra mostra Tarefas, Backlog, Sprints e Configurações, com
  `aria-current="page"` na aba ativa. Metadados por página (`generateMetadata` com o nome do projeto).
- [ ] Páginas de servidor que chamam `listBacklog` e `listSprints` (cache/revalidação explícitos, como as demais
  rotas dinâmicas) e tratam `NOT_FOUND` com `notFound()`.

### Task 4.2: tela Backlog

**Files:** Create `src/components/sprints/backlog-table.tsx` (cliente, só onde há estado: seleção e menus),
`backlog-row-actions.tsx`, `add-to-sprint-menu.tsx`, `backlog-filters.tsx`; `src/lib/backlog-filter-chips.ts`
(puro, no molde de `task-filter-chips.ts`).

- [ ] **Testes primeiro** (unitários de componente): linhas na ordem recebida; marcadores "Sem responsável",
  "Sem estimativa" e "Sem descrição" com texto (não só cor); "Subir" desabilitado na primeira linha e "Descer" na
  última; quem não tem `can.plan` não vê menus nem caixas; vazio mostra "Nenhuma demanda fora de sprint" com
  atalho para criar tarefa; seleção múltipla habilita "Adicionar à sprint" em lote; cartões (`TaskCard`-like) no
  celular em vez de tabela.
- [ ] Implementar: tabela de linha única (L4), primeira coluna fixa, filtros em `Popover` com GET e chips
  removíveis com "Limpar filtros" (L3); "Adicionar à sprint…" abre um `Popover` com as sprints Planejadas e Em
  andamento (sem controle nativo) e chama `addTasksToSprintAction`; `Subir`/`Descer`/`Mover para o topo` num menu
  por linha chamando `reorderBacklogAction`; erro do servidor (`sonner`) devolve a linha como estava.
- [ ] **E2E** `e2e/backlog.spec.ts` (matrícula e nomes próprios, como nos outros): ver o backlog, reordenar e
  recarregar mantém, incluir tarefa numa sprint a tira do backlog, filtro por marcador, axe nos dois temas,
  celular sem rolagem horizontal.

### Task 4.3: tela Sprints

**Files:** Create `src/components/sprints/sprint-list.tsx`, `sprint-status-badge.tsx` (reusa o padrão de
`StatusBadge`; "Vencida" como selo à parte), `new-sprint-dialog.tsx`, `sprint-form.tsx` (compartilhado com a
edição da Etapa 5).

- [ ] **Testes primeiro:** cada sprint mostra nome, estado, período com o fuso visível (ex.: "21/12 09:00 –
  28/12 18:00 (America/Sao_Paulo)"), responsável e "concluídas/total"; selo "Vencida" só no caso certo (hora
  injetada); "Nova sprint" só com `can.create`; o diálogo valida nome, período e responsável (`PersonField`),
  mostra o erro do servidor no campo (`name`, `endsAt`) e fecha em sucesso devolvendo o foco ao botão; sem
  controles nativos de seleção (a varredura `native-controls-scan` cobre). Campos de data e hora: componente
  existente de data do design system; se não houver de hora, usar dois campos (data + hora) montados em
  `AAAA-MM-DDTHH:mm` num `input hidden`, como a lição do `RadioGroup` na Tarefa 05.
- [ ] **E2E** `e2e/sprints.spec.ts`: criar sprint, nome repetido recusado, VIEW não vê "Nova sprint", axe, celular.
- [ ] **Fechamento da etapa:** lint, typecheck, format:check, build, testes e E2E só de `backlog` e `sprints`;
  capturas (desktop e celular, claro e escuro) conferidas contra o checklist de `docs/design/layout.md`;
  push, CI verde, estado atualizado; a pessoa valida no Preview; parar.

---

## Etapa 5 — Página da sprint, Encerrar, campo na tarefa, filtro e agrupamento

**Antes de começar:** ler `listTasks` e `parseTaskListFilters` (`src/server/tasks/queries.ts`,
`src/lib/validation/tasks.ts`), `task-group.tsx`, `task-detail.tsx`, `task-properties.tsx`, `timeline.ts` e
`src/lib/task-timeline.ts`.

### Task 5.1: filtro e agrupamento por sprint na lista

- [ ] Testes primeiro (unitário do parser de filtros e integração de `listTasks`): `?sprint=<id>` filtra pelas
  tarefas com participação aberta na sprint; `?sprint=backlog` pega as sem sprint; `?agrupar=sprint` cria um grupo
  por sprint (Em andamento, Planejada) e o grupo "Backlog" por último; sprint de outro projeto → nenhuma tarefa.
  A consulta de sprint dentro de `listTasks` usa só relações já liberadas pela varredura (`sprintLinks`); se
  precisar de `db.sprint`, a leitura fica em `src/server/sprints/queries.ts` e `listTasks` a chama.
- [ ] Implementar no `listTasks`, no chip de filtro ("Sprint: nome", removível) e no seletor de agrupamento.

### Task 5.2: página da sprint

**Files:** Create `src/app/(app)/projetos/[id]/sprints/[sprintId]/{page,loading,error,not-found}.tsx`,
`src/components/sprints/sprint-header.tsx`, `sprint-indicators.tsx`, `sprint-actions-menu.tsx`,
`edit-sprint-dialog.tsx`, `start-sprint-dialog.tsx`.

- [ ] **Testes primeiro:** cabeçalho de uma linha com trilha, nome, selo de estado e ações (Iniciar só em
  Planejada, Encerrar só em Em andamento, Editar, Cancelar; nada para quem não tem `manage`); objetivo e período
  num recolhível; indicadores "concluídas/total" e soma da estimativa, e "sem dados" quando nenhuma tarefa tem
  estimativa (critério 14); aviso na linha da tarefa com vencimento depois do `endsAt`; "Iniciar" mostra o
  diálogo de confirmação quando o servidor responde `field: "confirmLate"` e reenvia com `confirmLate=true`;
  sprint Encerrada ou Cancelada: lista e quadro somente leitura (sem edição na célula, sem "Mover para…", sem
  criação rápida).
- [ ] Implementar: o corpo reutiliza o componente de lista/quadro da página de tarefas com o filtro fixo da
  sprint (extrair o que for comum para um componente de servidor compartilhado em vez de duplicar); painel
  lateral continua abrindo por rota interceptada (verificar se a rota `@painel` cobre o caminho
  `sprints/[sprintId]/[numero]`; se não, criar a rota interceptada equivalente e testar o link compartilhável
  e o recarregar).
- [ ] **E2E** (`e2e/sprints.spec.ts`): fluxo planejar → iniciar (com e sem confirmação de vencimento) → tarefa
  adicionada depois aparece como "adicionada depois" → editar período (registrado).

### Task 5.3: tela Encerrar

**Files:** Create `src/app/(app)/projetos/[id]/sprints/[sprintId]/encerrar/{page,loading,error}.tsx`,
`src/components/sprints/close-sprint-form.tsx`.

- [ ] **Testes primeiro:** resumo no alto (concluídas, canceladas, bloqueadas, faltam); uma linha por pendência com
  a escolha "Voltar ao backlog" ou "Transferir para…" (sprints Planejadas do projeto, sem a atual); botão
  desabilitado até todas decididas e o resumo preenchido; o formulário monta `decisions` como
  `taskId:RETURN` / `taskId:TRANSFER:sprintId` num `input hidden` (lição do `RadioGroup` dentro de `<form action>`);
  erro do servidor ("pendência sem decisão") aparece e a página recarrega as pendências; "Cancelar sprint" usa a
  mesma tela, com resumo opcional; sem `manage` → `notFound()`/redirecionamento.
- [ ] **E2E:** encerrar com uma devolvida e uma transferida; a transferida aparece na outra sprint e a devolvida
  no backlog; a sprint vira somente leitura; "Vencida" aparece numa sprint Em andamento com fim no passado
  (preparada direto no banco do teste).

### Task 5.4: tarefa (detalhe e atividade)

- [ ] **Testes primeiro:** em Detalhes, o campo "Sprint" mostra a atual (link para a página da sprint) e o
  histórico (participações fechadas com o resultado), ou "Backlog"; a aba Atividade mostra os eventos
  `task.sprint` ("entrou na sprint X", "saiu", "transferida", "sprint encerrada"); quem tem EDIT troca de sprint
  pelo campo (chama as actions de incluir/remover); sem permissão, só leitura.
- [ ] Implementar em `task-properties.tsx`, `timeline.ts` e `task-timeline.ts`; `getTaskDetail` passa a devolver
  `sprint: { current, history }` (consulta em `src/server/sprints/queries.ts`).
- [ ] **Fechamento da etapa:** verificação do fechamento; E2E só de `sprints`, `backlog` e `tasks` (a tela de
  tarefa mudou); capturas; push; CI verde; estado; validação da pessoa no Preview; parar.

---

## Etapa 6 — Fechamento da Tarefa 06a

- [ ] Conferir os **16 critérios de aceite** da especificação, um a um, apontando o teste que cobre cada um
  (tabela no documento de estado). Critério sem teste → escrever o teste antes de seguir.
- [ ] Axe nos dois temas e conferência em 1366×768 e 390×844 nas telas Backlog, Sprints, página da sprint e
  Encerrar (`a11y.spec`: acrescentar as rotas novas; aumentar a espera do preparo dos E2E, como a lição da
  Tarefa 04 pede). Capturas fora do repositório, comparadas com o protótipo (marcadores 1 e 2).
- [ ] Registrar em `docs/design/layout.md` qualquer exceção às regras L1 a L9 que as telas novas exigirem, e em
  `AGENTS.md` (seção "Skills e integrações" e estrutura) só o que mudou de regra recorrente.
- [ ] Confirmar a migration em `eletra_hml` (aplicada antes da Etapa 4, com backup registrado) e o `current_database()`
  de cada comando; **nenhum comando em produção**.
- [ ] Verificação final do fechamento (lint, typecheck, format:check, build, testes da implementação); push; CI
  verde; Preview validado pela pessoa; documento de estado com as pendências (em especial tudo o que ficou para a
  06b); mover o estado para o histórico se o arquivo passar de ~170 linhas.
- [ ] Parar e perguntar se segue para a 06b.

---

## Autoavaliação do plano contra a especificação

| Requisito | Onde |
|---|---|
| R1 dados | Task 1.2 |
| R2 backlog | Tasks 2.1, 2.4, 2.5, 4.2 |
| R3 criar, editar, planejar | Tasks 2.3 a 2.5, 5.2 |
| R4 iniciar | Task 3.1, 5.2 |
| R5 encerrar e cancelar | Task 3.2, 5.3 |
| R6 telas | Etapas 4 e 5 |
| R7 servidor e permissões | Tasks 1.3, 1.4, 2.4, 2.5 |
| Critérios 1 a 16 | testes nas Tasks 1.2 a 5.4; conferência na Etapa 6 |

**Riscos conhecidos**
- `idListSchema` tem limite próprio (`MAX_ORDERED_ITEMS`); o limite de 100 tarefas por lote pode precisar de
  ajuste ao escrever o teste da Task 2.3.
- A rota interceptada do painel hoje é `tarefas/@painel/(.)[numero]`; a página da sprint pode exigir uma rota
  equivalente (Task 5.2) ou links para a rota de tarefas com `?sprint=`.
- `reorderBacklog` renumera todo o backlog; para projetos com milhares de tarefas abertas isso é caro. O limite
  prático já existente da lista (200) vale também aqui; se o backlog passar disso, abrir pendência para a 06b.

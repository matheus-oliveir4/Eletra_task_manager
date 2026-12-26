import { describe, expect, it } from "vitest";
import { prepareSprintGroups } from "@/components/sprints/sprint-rows";
import type { TaskGroup, TaskRow } from "@/server/tasks/queries";

const status = (category: "NOT_STARTED" | "DONE") => ({
  id: category,
  name: category,
  color: "NEUTRAL" as const,
  category,
});

function row(id: string, extra: Partial<TaskRow> = {}): TaskRow {
  return {
    id,
    number: 1,
    title: id,
    depth: 0,
    version: 1,
    status: status("NOT_STARTED"),
    priority: "MEDIUM",
    assignee: null,
    dueDate: null,
    overdue: false,
    completedOn: null,
    completedLate: false,
    blocked: false,
    waiting: false,
    archived: false,
    sprint: null,
    labels: [],
    values: {},
    can: { progress: true, update: true, labels: true, fields: true },
    subtasks: [],
    ...extra,
  };
}

const group = (rows: TaskRow[]): TaskGroup => ({
  key: "g",
  label: "G",
  rows,
});

const options = {
  endsOn: "2026-12-28",
  addedAfterStart: [] as string[],
  warnDue: true,
  readOnly: false,
};

const rowsOf = (groups: TaskGroup[]) => groups.flatMap((g) => g.rows);

describe("prepareSprintGroups", () => {
  it("marca a tarefa aberta que vence depois do último dia da sprint", () => {
    const out = rowsOf(
      prepareSprintGroups(
        [
          group([
            row("a", { dueDate: "2026-12-29" }),
            row("b", { dueDate: "2026-12-28" }),
            row("c", { dueDate: null }),
          ]),
        ],
        options,
      ),
    );
    expect(out.map((r) => r.dueAfterSprintEnd)).toEqual([true, false, false]);
  });

  it("concluída não recebe o aviso de vencimento", () => {
    const [done] = rowsOf(
      prepareSprintGroups(
        [group([row("a", { dueDate: "2026-12-30", status: status("DONE") })])],
        options,
      ),
    );
    expect(done.dueAfterSprintEnd).toBe(false);
  });

  it("sem warnDue (sprint já fechada) nenhuma linha é marcada", () => {
    const [only] = rowsOf(
      prepareSprintGroups([group([row("a", { dueDate: "2026-12-30" })])], {
        ...options,
        warnDue: false,
      }),
    );
    expect(only.dueAfterSprintEnd).toBe(false);
  });

  it("marca as tarefas adicionadas depois do início", () => {
    const out = rowsOf(
      prepareSprintGroups([group([row("a"), row("b")])], {
        ...options,
        addedAfterStart: ["b"],
      }),
    );
    expect(out.map((r) => r.addedAfterStart)).toEqual([false, true]);
  });

  it("somente leitura zera o que a pessoa pode editar, inclusive nas subtarefas", () => {
    const [parent] = rowsOf(
      prepareSprintGroups(
        [group([row("a", { subtasks: [row("a1", { depth: 1 })] })])],
        { ...options, readOnly: true },
      ),
    );
    const none = {
      progress: false,
      update: false,
      labels: false,
      fields: false,
    };
    expect(parent.can).toEqual(none);
    expect(parent.subtasks[0].can).toEqual(none);
  });

  it("não repete o selo da sprint em cada linha: a página já é dessa sprint", () => {
    const sprint = { id: "sp1", name: "Sprint 12", status: "ACTIVE" as const };
    const [only] = rowsOf(
      prepareSprintGroups([group([row("a", { sprint })])], options),
    );
    expect(only.sprint).toBeNull();
  });

  it("editável mantém as permissões como vieram e não altera a entrada", () => {
    const input = [group([row("a")])];
    const [only] = rowsOf(prepareSprintGroups(input, options));
    expect(only.can.update).toBe(true);
    expect(input[0].rows[0].dueAfterSprintEnd).toBeUndefined();
  });
});

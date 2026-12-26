"use client";

import Link from "next/link";
import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";
import { SelectField } from "@/components/forms/select-field";
import { IDLE_STATE } from "@/lib/form-state";
import { blockTypeahead } from "@/lib/block-typeahead";
import { formatDate } from "@/lib/dates";
import { SPRINT_OUTCOME_LABELS, SPRINT_STATUS_LABELS } from "@/lib/sprints";
import {
  addTasksToSprintAction,
  removeTasksFromSprintAction,
} from "@/server/sprints/actions";
import type { TaskSprintInfo } from "@/server/sprints/queries";

const BACKLOG = "";
const FAILED = "Não foi possível trocar a sprint. Tente de novo.";

function planData(sprintId: string, taskId: string) {
  const data = new FormData();
  data.set("sprintId", sprintId);
  data.set("taskIds", taskId);
  return data;
}

/**
 * Sprint da tarefa em Detalhes: a atual (link para a página dela) ou Backlog, e o histórico das anteriores com o
 * resultado. Quem planeja (`sprint.plan`) troca pelo campo: sair de uma sprint e entrar em outra são duas ações do
 * servidor, nessa ordem; se a inclusão for recusada depois de a tarefa sair, o aviso diz que ela voltou ao backlog.
 */
export function TaskSprintField({
  projectId,
  taskId,
  sprint,
  timeZone = "America/Sao_Paulo",
}: {
  projectId: string;
  taskId: string;
  sprint: TaskSprintInfo;
  timeZone?: string;
}) {
  const { current, history, options, canChange } = sprint;
  const [shown, setShown] = useOptimistic<string>(current?.id ?? BACKLOG);

  function change(next: string) {
    if (next === shown) return;
    startTransition(async () => {
      setShown(next);
      try {
        if (current) {
          const left = await removeTasksFromSprintAction(
            IDLE_STATE,
            planData(current.id, taskId),
          );
          if (left.status === "error") {
            toast.error(left.message);
            return;
          }
          if (!next) {
            if (left.status === "success") toast.success(left.message);
            return;
          }
        }
        const joined = await addTasksToSprintAction(
          IDLE_STATE,
          planData(next, taskId),
        );
        if (joined.status === "error")
          toast.error(
            current
              ? `${joined.message} A tarefa voltou ao backlog.`
              : joined.message,
          );
        else if (joined.status === "success") toast.success(joined.message);
      } catch {
        toast.error(FAILED);
      }
    });
  }

  const currentLink = current ? (
    <Link
      href={`/projetos/${projectId}/sprints/${current.id}`}
      className="underline underline-offset-4"
    >
      {current.name}
    </Link>
  ) : null;
  return (
    <div className="grid gap-2">
      {canChange ? (
        <>
          <SelectField
            id="tarefa-detalhe-sprint"
            label="Sprint"
            labelClassName="sr-only"
            value={shown}
            onTriggerKeyDown={blockTypeahead}
            onChange={(event) => change(event.target.value)}
            options={[
              { value: BACKLOG, label: "Backlog (sem sprint)" },
              ...options.map((option) => ({
                value: option.id,
                label: `${option.name} (${SPRINT_STATUS_LABELS[option.status]})`,
              })),
            ]}
          />
          {currentLink ? (
            <span className="text-sm font-normal">
              Abrir a página de {currentLink}
            </span>
          ) : null}
        </>
      ) : current ? (
        <span>
          {currentLink}{" "}
          <span className="text-muted-foreground font-normal">
            ({SPRINT_STATUS_LABELS[current.status]})
          </span>
        </span>
      ) : (
        <span>Backlog</span>
      )}
      {history.length > 0 ? (
        <ul
          aria-label="Histórico de sprints"
          className="text-muted-foreground grid gap-0.5 text-sm font-normal"
        >
          {history.map((entry) => (
            <li key={entry.id}>
              <Link
                href={`/projetos/${projectId}/sprints/${entry.sprintId}`}
                className="text-foreground underline underline-offset-4"
              >
                {entry.name}
              </Link>
              {" — "}
              {SPRINT_OUTCOME_LABELS[entry.outcome]}
              {" em "}
              <span className="tabular-nums">
                {formatDate(entry.at, timeZone)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

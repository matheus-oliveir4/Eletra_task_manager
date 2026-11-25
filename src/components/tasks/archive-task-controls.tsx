"use client";

import { Archive, ArchiveRestore } from "lucide-react";
import { ConfirmAction } from "@/components/projects/archive-controls";
import { Button } from "@/components/ui/button";
import { IDLE_STATE } from "@/lib/form-state";
import { archiveTaskAction, restoreTaskAction } from "@/server/tasks/actions";

type Props = { taskId: string; version: number };

const versionForm = ({ taskId, version }: Props) => {
  const data = new FormData();
  data.set("taskId", taskId);
  data.set("version", String(version));
  return data;
};

const subtaskPhrase = (count: number) =>
  count === 1
    ? "A subtarefa ativa também é arquivada. "
    : `As ${count} subtarefas ativas também são arquivadas. `;

/** D15: a confirmação diz o que vai junto, que tudo fica só leitura e que dá para restaurar. */
export function ArchiveTaskButton({
  subtasks,
  ...props
}: Props & { subtasks: number }) {
  return (
    <ConfirmAction
      trigger={
        <Button variant="outline" className="justify-self-start">
          <Archive className="size-4" aria-hidden />
          Arquivar tarefa
        </Button>
      }
      title="Arquivar tarefa?"
      description={`${subtasks > 0 ? subtaskPhrase(subtasks) : ""}A tarefa sai da lista padrão e fica somente leitura, com o histórico mantido. Você pode restaurar a tarefa depois pelo filtro Arquivadas.`}
      confirmLabel="Arquivar"
      run={() => archiveTaskAction(IDLE_STATE, versionForm(props))}
    />
  );
}

export function RestoreTaskButton(props: Props) {
  return (
    <ConfirmAction
      trigger={
        <Button variant="outline" size="sm" className="justify-self-start">
          <ArchiveRestore className="size-4" aria-hidden />
          Restaurar tarefa
        </Button>
      }
      title="Restaurar tarefa?"
      description="A tarefa volta a ser editável, junto com as subtarefas arquivadas com ela."
      confirmLabel="Restaurar"
      run={() => restoreTaskAction(IDLE_STATE, versionForm(props))}
    />
  );
}

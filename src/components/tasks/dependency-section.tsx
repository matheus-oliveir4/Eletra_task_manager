"use client";

import { Hourglass, Link2, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/forms/form-message";
import { PersonField } from "@/components/forms/person-field";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { ConfirmAction } from "@/components/projects/archive-controls";
import { StatusBadge } from "@/components/tasks/status-badge";
import { TaskNumber } from "@/components/tasks/task-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IDLE_STATE } from "@/lib/form-state";
import {
  DEPENDENCY_EFFECTS,
  DEPENDENCY_EFFECT_LABELS,
  MAX_DEPENDENCY_OPTIONS,
  waitingNotice,
} from "@/lib/task-dependencies";
import { formatTaskNumber } from "@/lib/tasks";
import {
  addDependencyAction,
  removeDependencyAction,
} from "@/server/tasks/actions";
import type {
  DependencyOption,
  TaskDependencyEntry,
} from "@/server/tasks/queries";

type Relation = TaskDependencyEntry["relation"];

const GROUPS: Array<{ relation: Relation; title: string; hint: string }> = [
  {
    relation: "waits",
    title: "Aguarda",
    hint: "Precisam terminar antes desta.",
  },
  {
    relation: "releases",
    title: "Libera",
    hint: "Esperam esta terminar.",
  },
  {
    relation: "related",
    title: "Relacionadas",
    hint: "Só referência, sem efeito no andamento.",
  },
];

const KIND_OPTIONS = [
  { value: "BLOCKS", label: "Uma aguarda a outra" },
  { value: "RELATED", label: "Só relacionadas" },
];

const DIRECTION_OPTIONS = [
  { value: "waits", label: "Esta tarefa aguarda a escolhida" },
  { value: "releases", label: "A escolhida aguarda esta tarefa" },
];

const EFFECT_OPTIONS = DEPENDENCY_EFFECTS.map((effect) => ({
  value: effect,
  label: DEPENDENCY_EFFECT_LABELS[effect],
}));

/** Predecessoras pendentes com efeito que impede o andamento desta tarefa. */
const blocking = (dependencies: TaskDependencyEntry[]) =>
  dependencies.filter(
    (dep) => dep.relation === "waits" && dep.pending && dep.effect !== "ALERT",
  );

/**
 * D23: aviso no topo do detalhe quando uma predecessora pendente impede iniciar ou concluir. Some quando
 * ela é concluída, cancelada ou arquivada.
 */
export function WaitingNotice({
  dependencies,
}: {
  dependencies: TaskDependencyEntry[];
}) {
  const lines = waitingNotice(
    blocking(dependencies).map((dep) => ({
      number: dep.task.number,
      effect: dep.effect,
    })),
  );
  if (lines.length === 0) return null;
  return (
    <section aria-labelledby="tarefa-aguardando">
      <Alert>
        <Hourglass aria-hidden />
        <AlertTitle>
          <h2 id="tarefa-aguardando">Aguardando dependência</h2>
        </AlertTitle>
        <AlertDescription>
          {lines.map((line) => (
            <p key={line}>
              {/* "T-12" não quebra no hífen em tela estreita. */}
              {line.split(/(T-\d+)/).map((part, index) =>
                index % 2 === 1 ? (
                  <span key={index} className="whitespace-nowrap">
                    {part}
                  </span>
                ) : (
                  part
                ),
              )}
            </p>
          ))}
        </AlertDescription>
      </Alert>
    </section>
  );
}

function AddDependencyForm({
  taskId,
  options,
  onDone,
}: {
  taskId: string;
  options: DependencyOption[];
  onDone: () => void;
}) {
  const [state, formAction] = useSafeAction(addDependencyAction);
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status === "success") {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const values = failure?.values;
  // A recusa devolve o tipo escolhido, que continua neste estado.
  const [kind, setKind] = useState("BLOCKS");
  const errors = failure?.fieldErrors;
  const key = JSON.stringify(values ?? {});

  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failure && !errors ? <FormMessage state={failure} /> : null}
      <input type="hidden" name="taskId" value={taskId} />
      <PersonField
        key={`tarefa:${key}`}
        id="tarefa-dependencia-tarefa"
        label="Tarefa"
        name="otherTaskId"
        required
        searchPlaceholder="Buscar por número ou título"
        emptyText="Nenhuma tarefa encontrada."
        defaultValue={values?.otherTaskId ?? ""}
        options={[
          { value: "", label: "Selecione a tarefa", disabled: true },
          ...options.map((option) => ({
            value: option.id,
            label: `${formatTaskNumber(option.number)} · ${option.title}`,
          })),
        ]}
        errors={errors?.otherTaskId}
      />
      <SelectField
        id="tarefa-dependencia-tipo"
        label="Tipo"
        name="kind"
        value={kind}
        onChange={(event) => setKind(event.target.value)}
        options={KIND_OPTIONS}
        errors={errors?.kind}
      />
      {kind === "BLOCKS" ? (
        <div className="grid gap-4">
          <SelectField
            key={`direcao:${key}`}
            id="tarefa-dependencia-direcao"
            label="Direção"
            name="direction"
            defaultValue={values?.direction ?? "waits"}
            options={DIRECTION_OPTIONS}
            errors={errors?.direction}
          />
          <SelectField
            key={`efeito:${key}`}
            id="tarefa-dependencia-efeito"
            label="Efeito"
            name="effect"
            defaultValue={values?.effect || "BLOCK_START"}
            options={EFFECT_OPTIONS}
            hint="Vale enquanto a tarefa aguardada não for concluída nem cancelada."
            errors={errors?.effect}
          />
        </div>
      ) : null}
      {options.length >= MAX_DEPENDENCY_OPTIONS ? (
        <p className="text-muted-foreground text-xs">
          Aparecem as {MAX_DEPENDENCY_OPTIONS.toLocaleString("pt-BR")} tarefas
          mais recentes do projeto.
        </p>
      ) : null}
      <SubmitButton pendingLabel="Adicionando…" className="justify-self-start">
        Adicionar
      </SubmitButton>
    </form>
  );
}

function AddDependencyButton({
  taskId,
  options,
}: {
  taskId: string;
  options: DependencyOption[];
}) {
  const [open, setOpen] = useState(false);
  // O diálogo fica montado mesmo quando a última opção é ligada: a resposta chega junto com a página
  // atualizada, e o formulário precisa continuar vivo para avisar o sucesso e fechar.
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {options.length > 0 ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
        >
          <Plus className="size-4" aria-hidden />
          Adicionar dependência
        </Button>
      ) : null}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adicionar dependência</DialogTitle>
          <DialogDescription>
            As duas tarefas mostram a ligação. A tarefa aguardada libera a outra
            quando é concluída ou cancelada.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <AddDependencyForm
            taskId={taskId}
            options={options}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function RemoveDependencyButton({
  taskId,
  dependency,
}: {
  taskId: string;
  dependency: TaskDependencyEntry;
}) {
  const number = formatTaskNumber(dependency.task.number);
  return (
    <ConfirmAction
      trigger={
        <Button
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          aria-label={`Remover dependência com ${number}`}
        >
          <X className="size-4" aria-hidden />
        </Button>
      }
      title="Remover dependência?"
      description={`A ligação com ${number} sai das duas tarefas. A linha do tempo registra a remoção.`}
      confirmLabel="Remover"
      run={() => {
        const data = new FormData();
        data.set("taskId", taskId);
        data.set("dependencyId", dependency.id);
        data.set("version", String(dependency.version));
        return removeDependencyAction(IDLE_STATE, data);
      }}
    />
  );
}

function DependencyItem({
  taskId,
  projectId,
  dependency,
}: {
  taskId: string;
  projectId: string;
  dependency: TaskDependencyEntry;
}) {
  const { task, effect } = dependency;
  return (
    <li className="flex items-center gap-2 px-4 py-2.5">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
        <Link
          href={`/projetos/${projectId}/tarefas/${task.number}`}
          className="hover:text-primary focus-visible:ring-ring/50 flex max-w-full min-w-0 items-baseline gap-2 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3"
        >
          <TaskNumber number={task.number} className="shrink-0" />
          <span className="font-medium break-words">
            {task.title}
            {task.archived ? (
              <span className="text-muted-foreground font-normal">
                {" "}
                (arquivada)
              </span>
            ) : null}
          </span>
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge name={task.status.name} color={task.status.color} />
          {effect ? (
            <Badge variant="outline">{DEPENDENCY_EFFECT_LABELS[effect]}</Badge>
          ) : null}
          {dependency.pending ? (
            <Badge variant="outline" className="bg-muted">
              <Hourglass className="size-3.5" aria-hidden />
              Pendente
            </Badge>
          ) : null}
        </div>
      </div>
      {dependency.removable ? (
        <RemoveDependencyButton taskId={taskId} dependency={dependency} />
      ) : null}
    </li>
  );
}

/** D23: o que esta tarefa aguarda, o que ela libera e as relacionadas, com adicionar e remover. */
export function DependencySection({
  taskId,
  projectId,
  dependencies,
  options,
  canAdd,
}: {
  taskId: string;
  projectId: string;
  dependencies: TaskDependencyEntry[];
  /** Tarefas que podem ser ligadas; vazia para quem não liga. */
  options: DependencyOption[];
  canAdd: boolean;
}) {
  const groups = GROUPS.map((group) => ({
    ...group,
    items: dependencies.filter((dep) => dep.relation === group.relation),
  })).filter((group) => group.items.length > 0);

  return (
    <section aria-labelledby="tarefa-dependencias" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="tarefa-dependencias"
          className="font-display text-lg font-semibold"
        >
          Dependências
        </h2>
        {canAdd ? (
          <AddDependencyButton taskId={taskId} options={options} />
        ) : null}
      </div>
      {groups.length === 0 ? (
        <p className="text-muted-foreground flex items-start gap-2 text-sm">
          <Link2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Nenhuma dependência.
            {canAdd
              ? " Ligue esta tarefa às que precisam terminar antes dela."
              : ""}
          </span>
        </p>
      ) : (
        <div className="grid gap-3">
          {groups.map((group) => {
            const id = `tarefa-dependencias-${group.relation}`;
            return (
              <div
                key={group.relation}
                className="bg-card grid rounded-lg border"
              >
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b px-4 py-2.5">
                  <h3 id={id} className="text-sm font-semibold">
                    {group.title}{" "}
                    <span className="text-muted-foreground font-normal tabular-nums">
                      ({group.items.length})
                    </span>
                  </h3>
                  <p className="text-muted-foreground text-xs">{group.hint}</p>
                </div>
                <ul aria-label={group.title} className="grid divide-y">
                  {group.items.map((dep) => (
                    <DependencyItem
                      key={dep.id}
                      taskId={taskId}
                      projectId={projectId}
                      dependency={dep}
                    />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      {canAdd && options.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Não há outra tarefa ativa no projeto para ligar.
        </p>
      ) : null}
    </section>
  );
}

import { Archive, Pencil } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ProjectPriorityBadge } from "@/components/projects/project-badges";
import {
  ArchiveTaskButton,
  RestoreTaskButton,
} from "@/components/tasks/archive-task-controls";
import { BackLink } from "@/components/tasks/back-link";
import { BlockButton, BlockNotice } from "@/components/tasks/block-panel";
import { Checklist } from "@/components/tasks/checklist";
import {
  DependencySection,
  WaitingNotice,
} from "@/components/tasks/dependency-section";
import { DuplicateTaskButton } from "@/components/tasks/duplicate-dialog";
import { FieldValues } from "@/components/tasks/field-values";
import { LabelPicker } from "@/components/tasks/label-picker";
import { StatusBadge } from "@/components/tasks/status-badge";
import { SubtaskSection } from "@/components/tasks/subtask-section";
import { TaskFlags, TaskNumber } from "@/components/tasks/task-badges";
import { TaskForm } from "@/components/tasks/task-form";
import {
  TaskDueDateField,
  TaskPrioritySelect,
} from "@/components/tasks/task-planning";
import {
  AssigneePicker,
  Collaborators,
  TaskStatusSelect,
} from "@/components/tasks/task-people";
import {
  TaskProperties,
  type PropertyRow,
} from "@/components/tasks/task-properties";
import { TaskSprintField } from "@/components/tasks/task-sprint-field";
import { TaskTabs } from "@/components/tasks/task-tabs";
import { TaskTimeline } from "@/components/tasks/task-timeline";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatDateOnly, formatDateTime } from "@/lib/dates";
import type { TaskTab } from "@/lib/task-tabs";
import { TASK_TYPE_LABELS, minutesToHours } from "@/lib/tasks";
import { updateTaskAction } from "@/server/tasks/actions";
import type { TaskDetail as TaskData } from "@/server/tasks/queries";
import type { TimelineEntry } from "@/server/tasks/timeline";

const missing = <span className="text-muted-foreground font-normal">—</span>;

function DateValue({ value }: { value: string | null }) {
  return value ? (
    <span className="tabular-nums">{formatDateOnly(value)}</span>
  ) : (
    missing
  );
}

function TextBlock({
  id,
  title,
  text,
}: {
  id: string;
  title: string;
  text: string | null;
}) {
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h2 id={id} className="font-display text-lg font-semibold">
        {title}
      </h2>
      {text ? (
        <p className="max-w-prose break-words whitespace-pre-line">{text}</p>
      ) : (
        <p className="text-muted-foreground text-sm">Não informado.</p>
      )}
    </section>
  );
}

/**
 * Conteúdo da tarefa em abas (L6), usado pela página inteira e, na Etapa 5, pelo painel lateral.
 * Cabeçalho e avisos ficam fora das abas; as consultas e as actions são as mesmas de antes.
 */
export function TaskDetail({
  task,
  timeline,
  projectId,
  timeZone,
  tab,
  inPanel = false,
}: {
  task: TaskData;
  timeline: TimelineEntry[];
  projectId: string;
  timeZone: string;
  tab: TaskTab;
  /** No painel lateral o link de volta à lista é redundante (fechar já volta); a trilha das principais fica. */
  inPanel?: boolean;
}) {
  const parent = task.trail.at(-1);

  const rows: PropertyRow[] = [
    {
      id: "status",
      label: "Status",
      control: task.can.progress,
      value: task.can.progress ? (
        <TaskStatusSelect
          taskId={task.id}
          version={task.version}
          statusId={task.status.id}
          statuses={task.statuses}
          timeZone={timeZone}
        />
      ) : (
        <StatusBadge name={task.status.name} color={task.status.color} />
      ),
    },
    {
      id: "responsavel",
      label: "Responsável",
      control: true,
      empty: !task.assignee,
      value: (
        <AssigneePicker
          taskId={task.id}
          version={task.version}
          assignee={task.assignee}
          members={task.members}
          canEdit={task.can.update}
          timeZone={timeZone}
        />
      ),
    },
    {
      id: "prioridade",
      label: "Prioridade",
      control: task.can.update,
      value: task.can.update ? (
        <TaskPrioritySelect
          taskId={task.id}
          version={task.version}
          priority={task.priority}
          timeZone={timeZone}
        />
      ) : (
        <ProjectPriorityBadge priority={task.priority} />
      ),
    },
    {
      id: "colaboradores",
      label: "Colaboradores",
      control: true,
      empty: task.collaborators.length === 0,
      value: (
        <Collaborators
          taskId={task.id}
          collaborators={task.collaborators}
          assigneeId={task.assignee?.id ?? null}
          members={task.members}
          canEdit={task.can.update}
          timeZone={timeZone}
        />
      ),
    },
    {
      id: "etiquetas",
      label: "Etiquetas",
      control: true,
      empty: task.labels.length === 0,
      value: (
        <LabelPicker
          taskId={task.id}
          version={task.version}
          labels={task.labels}
          options={task.labelOptions}
          canEdit={task.can.labels}
          timeZone={timeZone}
        />
      ),
    },
    {
      id: "lista",
      label: task.list ? "Lista" : "Tarefa principal",
      value: task.list
        ? `${task.list.name}${task.list.archived ? " (arquivada)" : ""}`
        : (parent?.title ?? missing),
    },
    // Subtarefa não participa de sprint; para as demais o campo aparece sempre, mesmo no backlog.
    ...(task.sprint.applicable
      ? [
          {
            id: "sprint",
            label: "Sprint",
            control: task.sprint.canChange,
            value: (
              <TaskSprintField
                projectId={projectId}
                taskId={task.id}
                sprint={task.sprint}
                timeZone={timeZone}
              />
            ),
          },
        ]
      : []),
    {
      id: "inicio",
      label: "Início",
      empty: !task.startDate,
      value: <DateValue value={task.startDate} />,
    },
    {
      id: "vencimento",
      label: "Vencimento",
      empty: !task.dueDate,
      control: task.can.update,
      value: task.can.update ? (
        <TaskDueDateField
          taskId={task.id}
          version={task.version}
          dueDate={task.dueDate}
          timeZone={timeZone}
        />
      ) : (
        <DateValue value={task.dueDate} />
      ),
    },
    // Gravada pelo sistema (R7): sem data não há linha a mostrar, nem como campo vazio.
    ...(task.completedOn
      ? [
          {
            id: "conclusao",
            label: "Conclusão",
            value: <DateValue value={task.completedOn} />,
          },
        ]
      : []),
    {
      id: "estimativa",
      label: "Estimativa",
      empty: task.estimateMinutes == null,
      value:
        task.estimateMinutes != null ? (
          <span className="tabular-nums">
            {minutesToHours(task.estimateMinutes)} h
          </span>
        ) : (
          missing
        ),
    },
    {
      id: "criada-por",
      label: "Criada por",
      value: (
        <>
          {task.createdBy.name}
          <span className="text-muted-foreground font-normal tabular-nums">
            {" "}
            em {formatDate(task.createdAt, timeZone)}
          </span>
        </>
      ),
    },
  ];

  const hasActions =
    (task.can.progress && !task.block) ||
    task.can.duplicate ||
    task.can.archive;

  const panels: Record<TaskTab, ReactNode> = {
    detalhes: (
      <>
        <section aria-labelledby="tarefa-dados" className="grid gap-4">
          <h2 id="tarefa-dados" className="sr-only">
            Dados da tarefa
          </h2>
          <TaskProperties rows={rows} />
        </section>

        {task.fields.length > 0 ? (
          <section aria-labelledby="tarefa-campos" className="grid gap-3">
            <h2
              id="tarefa-campos"
              className="font-display text-lg font-semibold"
            >
              Campos
            </h2>
            <FieldValues
              taskId={task.id}
              version={task.version}
              fields={task.fields}
              canEdit={task.can.fields}
              timeZone={timeZone}
            />
          </section>
        ) : null}

        <TextBlock
          id="tarefa-descricao"
          title="Descrição"
          text={task.description}
        />
        <TextBlock
          id="tarefa-criterios"
          title="Critérios de aceite"
          text={task.acceptanceCriteria}
        />

        {task.can.update ? (
          <details className="bg-card rounded-lg border">
            <summary className="focus-visible:ring-ring/50 flex cursor-pointer items-center gap-2 rounded-lg p-4 font-medium outline-none focus-visible:ring-3">
              <Pencil className="size-4" aria-hidden />
              Editar dados da tarefa
            </summary>
            <div className="border-t p-4">
              <TaskForm
                mode="edit"
                action={updateTaskAction}
                projectId={projectId}
                timeZone={timeZone}
                lists={task.list ? task.lists : []}
                initial={{
                  id: task.id,
                  version: task.version,
                  title: task.title,
                  description: task.description,
                  type: task.type,
                  acceptanceCriteria: task.acceptanceCriteria,
                  priority: task.priority,
                  listId: task.list?.id ?? null,
                  startDate: task.startDate,
                  dueDate: task.dueDate,
                  estimateMinutes: task.estimateMinutes,
                }}
              />
            </div>
          </details>
        ) : null}

        {hasActions ? (
          <section aria-labelledby="tarefa-acoes" className="grid gap-3">
            <h2 id="tarefa-acoes" className="sr-only">
              Ações da tarefa
            </h2>
            <div className="flex flex-wrap items-start gap-3">
              {task.can.progress && !task.block ? (
                <BlockButton
                  taskId={task.id}
                  version={task.version}
                  members={task.members}
                  timeZone={timeZone}
                />
              ) : null}
              {task.can.duplicate ? (
                <DuplicateTaskButton
                  taskId={task.id}
                  number={task.number}
                  subtasks={task.progress.total}
                />
              ) : null}
              {task.can.archive ? (
                <ArchiveTaskButton
                  taskId={task.id}
                  version={task.version}
                  subtasks={task.progress.total}
                />
              ) : null}
            </div>
          </section>
        ) : null}
      </>
    ),
    subtarefas: (
      <>
        <SubtaskSection
          projectId={projectId}
          number={task.number}
          subtasks={task.subtasks}
          progress={task.progress}
          canCreate={task.can.createSubtask}
        />
        <DependencySection
          taskId={task.id}
          projectId={projectId}
          dependencies={task.dependencies}
          options={task.dependencyOptions}
          canAdd={task.can.dependencies}
        />
      </>
    ),
    checklist: (
      <Checklist
        taskId={task.id}
        items={task.checklist}
        canEdit={task.can.checklist}
        canToggle={task.can.progress}
        canConvert={task.can.convertItem}
        timeZone={timeZone}
      />
    ),
    atividade: (
      <section aria-labelledby="tarefa-historico" className="grid gap-4">
        <h2
          id="tarefa-historico"
          className="font-display text-lg font-semibold"
        >
          Linha do tempo
        </h2>
        <TaskTimeline entries={timeline} timeZone={timeZone} />
      </section>
    ),
  };

  return (
    <div className="grid gap-6">
      <header className="grid gap-3">
        <nav
          aria-label="Trilha"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 empty:hidden"
        >
          {inPanel ? null : (
            <BackLink
              href={`/projetos/${projectId}/tarefas`}
              label={`Tarefas de ${task.project.name}`}
            />
          )}
          {task.trail.map((item) => (
            <Link
              key={item.number}
              href={`/projetos/${projectId}/tarefas/${item.number}`}
              className="text-muted-foreground hover:text-foreground inline-flex max-w-full items-center gap-1.5 text-sm underline-offset-4 hover:underline"
            >
              <span aria-hidden>/</span>
              <TaskNumber number={item.number} />
              <span className="truncate">{item.title}</span>
            </Link>
          ))}
        </nav>
        <div className="grid gap-3">
          <h1 className="font-display text-3xl font-semibold break-words">
            <TaskNumber number={task.number} className="mb-1 block text-sm" />{" "}
            <span className="sr-only">·</span> {task.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge name={task.status.name} color={task.status.color} />
            <ProjectPriorityBadge priority={task.priority} />
            <Badge variant="outline">{TASK_TYPE_LABELS[task.type]}</Badge>
            {parent ? (
              <span className="text-muted-foreground text-sm">Subtarefa</span>
            ) : null}
            <TaskFlags
              overdue={task.overdue}
              completedLate={task.completedLate}
              blocked={task.blocked}
              waiting={task.dependencies.some((dep) => dep.pending)}
            />
          </div>
        </div>
      </header>

      {task.project.archived ? (
        <Alert>
          <Archive aria-hidden />
          <AlertTitle>Projeto arquivado — somente leitura</AlertTitle>
          <AlertDescription>
            As tarefas não podem ser alteradas até o projeto ser restaurado.
          </AlertDescription>
        </Alert>
      ) : task.archived ? (
        <Alert>
          <Archive aria-hidden />
          <AlertTitle>Tarefa arquivada — somente leitura</AlertTitle>
          <AlertDescription className="grid gap-3">
            <span>
              Arquivada por {task.archived.by ?? "pessoa removida"} em{" "}
              {formatDateTime(task.archived.at, timeZone)}.
            </span>
            {task.can.restore ? (
              <RestoreTaskButton taskId={task.id} version={task.version} />
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {task.block ? (
        <BlockNotice
          taskId={task.id}
          version={task.version}
          block={task.block}
          canUnblock={task.can.progress}
          timeZone={timeZone}
        />
      ) : null}

      <WaitingNotice dependencies={task.dependencies} />

      <TaskTabs
        key={task.id}
        value={tab}
        panels={panels}
        counts={{
          subtarefas: task.progress.total,
          checklist: task.checklist.length,
        }}
      />
    </div>
  );
}

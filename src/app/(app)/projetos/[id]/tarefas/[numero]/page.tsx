import { Archive, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ProjectPriorityBadge } from "@/components/projects/project-badges";
import {
  ArchiveTaskButton,
  RestoreTaskButton,
} from "@/components/tasks/archive-task-controls";
import { BackLink } from "@/components/tasks/back-link";
import { BlockButton, BlockNotice } from "@/components/tasks/block-panel";
import { Checklist } from "@/components/tasks/checklist";
import { DuplicateTaskButton } from "@/components/tasks/duplicate-dialog";
import {
  DependencySection,
  WaitingNotice,
} from "@/components/tasks/dependency-section";
import { FieldValues } from "@/components/tasks/field-values";
import { LabelPicker } from "@/components/tasks/label-picker";
import { StatusBadge } from "@/components/tasks/status-badge";
import { SubtaskSection } from "@/components/tasks/subtask-section";
import { TaskFlags, TaskNumber } from "@/components/tasks/task-badges";
import { TaskForm } from "@/components/tasks/task-form";
import {
  AssigneePicker,
  Collaborators,
  TaskStatusSelect,
} from "@/components/tasks/task-people";
import { TaskTimeline } from "@/components/tasks/task-timeline";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatDateOnly, formatDateTime } from "@/lib/dates";
import { TASK_TYPE_LABELS, minutesToHours, parseTaskNumber } from "@/lib/tasks";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { updateTaskAction } from "@/server/tasks/actions";
import { getTaskDetail } from "@/server/tasks/queries";
import { getTaskTimeline } from "@/server/tasks/timeline";
import { taskTitle } from "../task-title";
import { PageContainer } from "@/components/app-shell/page-container";

// D19: dinâmica, sem cache; quem recarrega vê as mudanças de outros integrantes (AC-06).
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; numero: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id, numero } = await params;
  return taskTitle(id, numero);
}

/** Só dígitos na URL (o link usa o número puro); qualquer outra coisa é 404 sem consultar o banco. */
function numberOrNotFound(segment: string): number {
  const number = /^\d+$/.test(segment) ? parseTaskNumber(segment) : null;
  if (number === null) notFound();
  return number;
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="font-medium break-words">{children}</dd>
    </div>
  );
}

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

export default async function TaskPage({ params }: Params) {
  const actor = await requireUser();
  const { id, numero } = await params;
  const projectId = routeIdOrNotFound(id);
  const number = numberOrNotFound(numero);
  const task = await orNotFound(getTaskDetail(actor, projectId, number));
  // A tarefa pode sumir entre as duas leituras: também vira 404.
  const timeline = await orNotFound(getTaskTimeline(actor, task.id));
  const timeZone = actor.organization.timezone;
  const parent = task.trail.at(-1);

  return (
    <PageContainer variant="trabalho" className="grid gap-8">
      <header className="grid gap-3">
        <nav
          aria-label="Trilha"
          className="flex flex-wrap items-center gap-x-3 gap-y-1"
        >
          <BackLink
            href={`/projetos/${projectId}/tarefas`}
            label={`Tarefas de ${task.project.name}`}
          />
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

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* No celular, status e pessoas vêm antes do conteúdo; no desktop, na coluna lateral. */}
        <aside
          aria-labelledby="tarefa-andamento"
          className="grid content-start gap-6 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1 lg:self-start"
        >
          {/* Vem logo depois do <h1> no DOM: o <h2> evita pular para os <h3> de pessoas. */}
          <h2 id="tarefa-andamento" className="sr-only">
            Andamento e pessoas
          </h2>
          {task.can.progress ? (
            <TaskStatusSelect
              taskId={task.id}
              version={task.version}
              statusId={task.status.id}
              statuses={task.statuses}
              timeZone={timeZone}
            />
          ) : null}
          <AssigneePicker
            taskId={task.id}
            version={task.version}
            assignee={task.assignee}
            members={task.members}
            canEdit={task.can.update}
            timeZone={timeZone}
          />
          <Collaborators
            taskId={task.id}
            collaborators={task.collaborators}
            assigneeId={task.assignee?.id ?? null}
            members={task.members}
            canEdit={task.can.update}
            timeZone={timeZone}
          />
          <LabelPicker
            taskId={task.id}
            version={task.version}
            labels={task.labels}
            options={task.labelOptions}
            canEdit={task.can.labels}
            timeZone={timeZone}
          />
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
        </aside>
        <div className="grid min-w-0 content-start gap-8 lg:col-start-1 lg:row-start-1">
          <section aria-labelledby="tarefa-dados" className="grid gap-4">
            <h2 id="tarefa-dados" className="sr-only">
              Dados da tarefa
            </h2>
            <dl className="bg-card grid gap-4 rounded-lg border p-4 sm:grid-cols-2 xl:grid-cols-3">
              <Detail label={task.list ? "Lista" : "Tarefa principal"}>
                {task.list
                  ? `${task.list.name}${task.list.archived ? " (arquivada)" : ""}`
                  : (parent?.title ?? missing)}
              </Detail>
              <Detail label="Início">
                <DateValue value={task.startDate} />
              </Detail>
              <Detail label="Vencimento">
                <DateValue value={task.dueDate} />
              </Detail>
              <Detail label="Estimativa">
                {task.estimateMinutes != null ? (
                  <span className="tabular-nums">
                    {minutesToHours(task.estimateMinutes)} h
                  </span>
                ) : (
                  missing
                )}
              </Detail>
              <Detail label="Criada por">
                {task.createdBy.name}
                <span className="text-muted-foreground font-normal tabular-nums">
                  {" "}
                  em {formatDate(task.createdAt, timeZone)}
                </span>
              </Detail>
            </dl>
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

          <Checklist
            taskId={task.id}
            items={task.checklist}
            canEdit={task.can.checklist}
            canToggle={task.can.progress}
            canConvert={task.can.convertItem}
            timeZone={timeZone}
          />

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

          <section aria-labelledby="tarefa-historico" className="grid gap-4">
            <h2
              id="tarefa-historico"
              className="font-display text-lg font-semibold"
            >
              Linha do tempo
            </h2>
            <TaskTimeline entries={timeline} timeZone={timeZone} />
          </section>
        </div>
      </div>
    </PageContainer>
  );
}

import {
  Archive,
  ArrowLeft,
  Inbox,
  ListTodo,
  Settings,
  ShieldCheck,
  Zap,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateOnly, formatDateTime } from "@/lib/dates";
import { hasLevel, PERMISSION_LEVEL_LABELS } from "@/lib/permission-levels";
import { TaskSummaryCard } from "@/components/tasks/task-summary-card";
import type { ProjectOverview as Overview } from "@/server/projects/queries";
import type { ProjectTaskSummary } from "@/server/tasks/queries";
import { RestoreProjectButton } from "./archive-controls";
import { ProjectPriorityBadge, ProjectStatusBadge } from "./project-badges";

/** Link de volta à lista, comum às páginas do projeto. */
export function BackToProjects() {
  return (
    <Link
      href="/projetos"
      className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm underline-offset-4 hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden />
      Projetos
    </Link>
  );
}

/** Faixa do projeto arquivado (D6): só leitura para todos, com quem e quando arquivou. */
export function ArchivedBanner({
  archived,
  timeZone,
}: {
  archived: NonNullable<Overview["archived"]>;
  timeZone: string;
}) {
  return (
    <Alert>
      <Archive aria-hidden />
      <AlertTitle>Projeto arquivado — somente leitura</AlertTitle>
      <AlertDescription>
        Arquivado por {archived.by ?? "pessoa removida"} em{" "}
        {formatDateTime(archived.at, timeZone)}. Nada pode ser alterado até
        alguém que administra o projeto restaurá-lo.
      </AlertDescription>
    </Alert>
  );
}

/** Quem pode abrir as configurações: quem edita os dados ou administra o projeto. */
export function canOpenSettings(project: Overview): boolean {
  return project.canUpdate || hasLevel(project.permission.level, "ADMIN");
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

function TextSection({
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

export function ProjectOverview({
  project,
  timeZone,
  taskSummary,
}: {
  project: Overview;
  timeZone: string;
  taskSummary: ProjectTaskSummary;
}) {
  const access = `${PERMISSION_LEVEL_LABELS[project.permission.level]}${
    project.permission.finance ? " com Financeiro" : ""
  }`;
  return (
    <div className="grid gap-8">
      <header className="grid gap-3">
        <BackToProjects />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="grid min-w-0 gap-3">
            <h1 className="font-display text-3xl font-semibold break-words">
              {project.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <ProjectStatusBadge status={project.status} />
              <ProjectPriorityBadge priority={project.priority} />
              <span className="text-muted-foreground inline-flex items-center gap-1 text-sm">
                <ShieldCheck className="size-4" aria-hidden />
                Seu acesso: {access}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={`/projetos/${project.id}/tarefas`}>
                <ListTodo className="size-4" aria-hidden />
                Tarefas
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/projetos/${project.id}/backlog`}>
                <Inbox className="size-4" aria-hidden />
                Backlog
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/projetos/${project.id}/sprints`}>
                <Zap className="size-4" aria-hidden />
                Sprints
              </Link>
            </Button>
            {canOpenSettings(project) ? (
              <Button asChild variant="outline">
                <Link href={`/projetos/${project.id}/configuracoes`}>
                  <Settings className="size-4" aria-hidden />
                  Configurações
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {project.archived ? (
        <div className="grid gap-3">
          <ArchivedBanner archived={project.archived} timeZone={timeZone} />
          {project.canRestore ? (
            <RestoreProjectButton
              projectId={project.id}
              version={project.version}
            />
          ) : null}
        </div>
      ) : null}

      <TaskSummaryCard projectId={project.id} summary={taskSummary} />

      <section aria-labelledby="projeto-dados" className="grid gap-4">
        <h2 id="projeto-dados" className="sr-only">
          Dados do projeto
        </h2>
        <dl className="bg-card grid gap-4 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Espaço">
            {project.space.name}
            {project.space.archived ? (
              <span className="text-muted-foreground font-normal">
                {" "}
                (arquivado)
              </span>
            ) : null}
          </Detail>
          <Detail label="Pasta">{project.folder?.name ?? missing}</Detail>
          <Detail label="Gestor">{project.manager.name}</Detail>
          <Detail label="Início previsto">
            {project.plannedStart ? (
              <span className="tabular-nums">
                {formatDateOnly(project.plannedStart)}
              </span>
            ) : (
              missing
            )}
          </Detail>
          <Detail label="Término previsto">
            {project.plannedEnd ? (
              <span className="tabular-nums">
                {formatDateOnly(project.plannedEnd)}
              </span>
            ) : (
              missing
            )}
          </Detail>
          <Detail label="Criado por">
            {project.createdBy.name}
            <span className="text-muted-foreground font-normal tabular-nums">
              {" "}
              em {formatDate(project.createdAt, timeZone)}
            </span>
          </Detail>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <TextSection
          id="projeto-descricao"
          title="Descrição"
          text={project.description}
        />
        <TextSection
          id="projeto-objetivo"
          title="Objetivo"
          text={project.objective}
        />
        <TextSection id="projeto-escopo" title="Escopo" text={project.scope} />
      </div>
    </div>
  );
}

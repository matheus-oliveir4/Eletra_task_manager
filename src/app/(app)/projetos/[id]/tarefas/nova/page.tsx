import { Layers } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { NoPermission } from "@/components/feedback/no-permission";
import { BackLink } from "@/components/tasks/back-link";
import { TaskForm } from "@/components/tasks/task-form";
import { TaskNumber } from "@/components/tasks/task-badges";
import { formatTaskNumber, parseTaskNumber } from "@/lib/tasks";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { createTaskAction } from "@/server/tasks/actions";
import { getTaskFormContext } from "@/server/tasks/queries";
import { projectTitle } from "../../project-title";
import { PageContainer } from "@/components/app-shell/page-container";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return projectTitle((await params).id, (name) => `Nova tarefa — ${name}`);
}

/** `?pai=<numero>` cria subtarefa; número inválido é 404 (como o detalhe). */
function parentFrom(value: string | string[] | undefined): number | null {
  if (value === undefined) return null;
  const number =
    typeof value === "string" && /^\d+$/.test(value)
      ? parseTaskNumber(value)
      : null;
  if (number === null) notFound();
  return number;
}

export default async function NewTaskPage({ params, searchParams }: Props) {
  const actor = await requireUser();
  const projectId = routeIdOrNotFound((await params).id);
  const parentNumber = parentFrom((await searchParams).pai);
  const context = await orNotFound(
    getTaskFormContext(actor, projectId, parentNumber),
  );
  if (context.blockedReason === "forbidden") return <NoPermission />;

  const back = context.parent
    ? {
        href: `/projetos/${projectId}/tarefas/${context.parent.number}`,
        label: `${formatTaskNumber(context.parent.number)} · ${context.parent.title}`,
      }
    : { href: `/projetos/${projectId}/tarefas`, label: "Tarefas" };

  return (
    <PageContainer variant="leitura">
      <div className="grid max-w-3xl gap-6">
        <header className="grid gap-3">
          <BackLink {...back} />
          <h1 className="font-display text-3xl font-semibold">
            {context.parent ? "Nova subtarefa" : "Nova tarefa"}
          </h1>
          <p className="text-muted-foreground">
            {context.parent ? (
              <>
                Dentro de <TaskNumber number={context.parent.number} />{" "}
                <span className="text-foreground">{context.parent.title}</span>,
                no projeto {context.project.name}.
              </>
            ) : (
              <>No projeto {context.project.name}.</>
            )}
          </p>
        </header>
        {context.blockedReason === "lastLevel" ? (
          <EmptyState
            icon={Layers}
            title="Esta tarefa já está no último nível de subtarefas"
            description="Crie a nova subtarefa dentro da tarefa principal acima dela."
          />
        ) : context.blockedReason === "archived" ? (
          <EmptyState
            icon={Layers}
            title="Não é possível criar tarefas aqui"
            description="O projeto ou a tarefa principal está arquivado. Restaure-o para criar tarefas."
          />
        ) : (
          <TaskForm
            mode="create"
            action={createTaskAction}
            projectId={projectId}
            timeZone={actor.organization.timezone}
            lists={context.lists}
            members={context.members}
            parentNumber={context.parent?.number}
          />
        )}
      </div>
    </PageContainer>
  );
}

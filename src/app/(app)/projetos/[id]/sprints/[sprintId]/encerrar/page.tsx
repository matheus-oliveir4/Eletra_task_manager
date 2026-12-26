import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageContainer } from "@/components/app-shell/page-container";
import { CloseSprintForm } from "@/components/sprints/close-sprint-form";
import { BackLink } from "@/components/tasks/back-link";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getCloseSprintPage } from "@/server/sprints/queries";
import { projectTitle } from "../../../project-title";

// A sprint e as pendências são lidas a cada requisição; nada desta página vai para cache.
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string; sprintId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return projectTitle((await params).id, (name) => `Encerrar sprint — ${name}`);
}

export default async function CloseSprintRoute({
  params,
  searchParams,
}: Props) {
  const actor = await requireUser();
  const route = await params;
  const projectId = routeIdOrNotFound(route.id);
  const sprintId = routeIdOrNotFound(route.sprintId);
  const query = await searchParams;
  const page = await orNotFound(getCloseSprintPage(actor, projectId, sprintId));
  // Quem não gere a sprint não tem o que fazer aqui, e a tela não revela que ela existe.
  if (!page.can.manage) notFound();
  const sprintHref = `/projetos/${projectId}/sprints/${sprintId}`;
  const open =
    page.sprint.status === "PLANNED" || page.sprint.status === "ACTIVE";
  if (!open || page.project.archived) redirect(sprintHref);
  // Planejada só pode ser cancelada (nunca começou); Em andamento encerra, ou cancela com `?acao=cancelar`.
  const mode =
    page.sprint.status === "PLANNED" || query.acao === "cancelar"
      ? "cancel"
      : "close";
  return (
    <PageContainer variant="leitura" className="grid gap-4">
      <header className="grid gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <BackLink href={sprintHref} label={page.sprint.name} />
          <span className="text-muted-foreground" aria-hidden>
            /
          </span>
          <h1 className="font-display text-xl font-semibold">
            {mode === "close" ? "Encerrar sprint" : "Cancelar sprint"}
          </h1>
        </div>
        {page.sprint.status === "PLANNED" ? (
          <p className="text-muted-foreground text-sm">
            Esta sprint ainda não começou, então só pode ser cancelada.
          </p>
        ) : null}
      </header>
      <CloseSprintForm
        projectId={projectId}
        sprint={{
          id: page.sprint.id,
          name: page.sprint.name,
          version: page.sprint.version,
        }}
        mode={mode}
        counts={page.counts}
        pending={page.pending}
        targets={page.targets}
      />
    </PageContainer>
  );
}

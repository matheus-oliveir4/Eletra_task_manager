import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-container";
import { ProjectTabs } from "@/components/projects/project-tabs";
import { BacklogFilters } from "@/components/sprints/backlog-filters";
import { BacklogTable } from "@/components/sprints/backlog-table";
import { BackLink } from "@/components/tasks/back-link";
import { DensityToggle } from "@/components/tasks/density-toggle";
import { FilterChips } from "@/components/tasks/filter-chips";
import { FilterPopover } from "@/components/tasks/filter-popover";
import { Button } from "@/components/ui/button";
import { backlogChips, parseBacklogFilters } from "@/lib/backlog-filter-chips";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getProjectOverview } from "@/server/projects/queries";
import { listBacklog } from "@/server/sprints/queries";
import { listProjectMembers } from "@/server/tasks/queries";
import { projectTitle } from "../project-title";

// O acesso e o backlog são lidos a cada requisição; nada desta página vai para cache.
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return projectTitle((await params).id, (name) => `Backlog — ${name}`);
}

export default async function BacklogPage({ params, searchParams }: Props) {
  const actor = await requireUser();
  const projectId = routeIdOrNotFound((await params).id);
  const filters = parseBacklogFilters(await searchParams);
  const [project, backlog, members] = await orNotFound(
    Promise.all([
      getProjectOverview(actor, projectId),
      listBacklog(actor, projectId, filters),
      listProjectMembers(actor, projectId),
    ]),
  );
  const basePath = `/projetos/${projectId}/backlog`;
  const { chips, clearHref, count } = backlogChips(filters, members, basePath);
  return (
    <PageContainer
      variant="trabalho"
      className="grid grid-cols-[minmax(0,1fr)] gap-3"
    >
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <BackLink href={`/projetos/${projectId}`} label={project.name} />
          <span className="text-muted-foreground" aria-hidden>
            /
          </span>
          <h1 className="font-display text-xl font-semibold">Backlog</h1>
          <ProjectTabs projectId={projectId} current="backlog" />
        </div>
        {backlog.can.plan && !project.archived ? (
          <Button asChild>
            {/* Link comum: a rota interceptada do painel (`[numero]`) capturaria `nova` na navegação suave. */}
            <a href={`/projetos/${projectId}/tarefas/nova`}>
              <Plus className="size-4" aria-hidden />
              Nova tarefa
            </a>
          </Button>
        ) : null}
      </header>
      {project.archived ? (
        <p className="text-muted-foreground text-sm">
          Projeto arquivado: o backlog é só leitura.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <FilterPopover activeCount={count}>
          <BacklogFilters filters={filters} members={members} />
        </FilterPopover>
        <div className="sm:ml-auto">
          <DensityToggle />
        </div>
      </div>
      <FilterChips chips={chips} clearHref={clearHref} />
      <BacklogTable
        projectId={projectId}
        rows={backlog.rows}
        sprints={backlog.sprints}
        canPlan={backlog.can.plan}
        filtered={count > 0}
      />
    </PageContainer>
  );
}

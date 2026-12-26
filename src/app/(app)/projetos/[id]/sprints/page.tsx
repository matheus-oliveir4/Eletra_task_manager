import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-container";
import { ProjectTabs } from "@/components/projects/project-tabs";
import { NewSprintDialog } from "@/components/sprints/new-sprint-dialog";
import { SprintList } from "@/components/sprints/sprint-list";
import { BackLink } from "@/components/tasks/back-link";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getProjectOverview } from "@/server/projects/queries";
import { listSprints } from "@/server/sprints/queries";
import { listProjectMembers } from "@/server/tasks/queries";
import { projectTitle } from "../project-title";

// O acesso e as sprints são lidos a cada requisição; nada desta página vai para cache.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return projectTitle((await params).id, (name) => `Sprints — ${name}`);
}

export default async function SprintsPage({ params }: Props) {
  const actor = await requireUser();
  const projectId = routeIdOrNotFound((await params).id);
  const [project, result, members] = await orNotFound(
    Promise.all([
      getProjectOverview(actor, projectId),
      listSprints(actor, projectId),
      listProjectMembers(actor, projectId),
    ]),
  );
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
          <h1 className="font-display text-xl font-semibold">Sprints</h1>
          <ProjectTabs projectId={projectId} current="sprints" />
        </div>
        {result.can.create ? (
          <NewSprintDialog
            projectId={projectId}
            members={members}
            defaultOwnerId={actor.id}
            timeZone={actor.organization.timezone}
          />
        ) : null}
      </header>
      {project.archived ? (
        <p className="text-muted-foreground text-sm">
          Projeto arquivado: as sprints são só leitura.
        </p>
      ) : null}
      <SprintList
        projectId={projectId}
        sprints={result.sprints}
        canCreate={result.can.create}
      />
    </PageContainer>
  );
}

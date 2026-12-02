import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-container";
import { ProjectOverview } from "@/components/projects/project-overview";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getProjectOverview } from "@/server/projects/queries";
import { projectTaskSummary } from "@/server/tasks/queries";
import { projectTitle } from "./project-title";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return projectTitle((await params).id);
}

export default async function ProjectPage({ params }: Params) {
  const actor = await requireUser();
  const projectId = routeIdOrNotFound((await params).id);
  const [project, taskSummary] = await orNotFound(
    Promise.all([
      getProjectOverview(actor, projectId),
      projectTaskSummary(actor, projectId),
    ]),
  );
  return (
    <PageContainer variant="trabalho">
      <ProjectOverview
        project={project}
        timeZone={actor.organization.timezone}
        taskSummary={taskSummary}
      />
    </PageContainer>
  );
}

import { LayoutGrid } from "lucide-react";
import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-container";
import { EmptyState } from "@/components/feedback/empty-state";
import { NoPermission } from "@/components/feedback/no-permission";
import { BackToProjects } from "@/components/projects/project-overview";
import { ProjectForm } from "@/components/projects/project-form";
import { can } from "@/server/authz/policy";
import { requireUser } from "@/server/auth/session";
import { createProjectAction } from "@/server/projects/actions";
import { listActiveSpacesWithFolders } from "@/server/spaces/queries";

export const metadata: Metadata = { title: "Novo projeto" };
export const dynamic = "force-dynamic";

export default async function NewProjectPage() {
  const actor = await requireUser();
  if (!can(actor, "project.create", { spaceArchived: false }))
    return <NoPermission />;
  const spaces = await listActiveSpacesWithFolders(actor);

  return (
    <PageContainer variant="leitura">
      <div className="grid max-w-3xl gap-6">
        <header className="grid gap-3">
          <BackToProjects />
          <div className="grid gap-1">
            <h1 className="font-display text-3xl font-semibold">
              Novo projeto
            </h1>
            <p className="text-muted-foreground">
              Você será o gestor do projeto e poderá compartilhá-lo depois.
            </p>
          </div>
        </header>
        {spaces.length === 0 ? (
          <EmptyState
            icon={LayoutGrid}
            title="Nenhum espaço disponível"
            description="Todo projeto fica num espaço. Peça a um administrador para criar um espaço e tente de novo."
          />
        ) : (
          <ProjectForm
            mode="create"
            action={createProjectAction}
            timeZone={actor.organization.timezone}
            spaces={spaces}
          />
        )}
      </div>
    </PageContainer>
  );
}

import type { Metadata } from "next";
import { NoPermission } from "@/components/feedback/no-permission";
import {
  ArchivedBanner,
  canOpenSettings,
} from "@/components/projects/project-overview";
import {
  ProjectForm,
  type ProjectSpaceOption,
} from "@/components/projects/project-form";
import {
  ArchiveProjectButton,
  RestoreProjectButton,
} from "@/components/projects/archive-controls";
import { ManagerForm } from "@/components/projects/manager-form";
import { SharePanel } from "@/components/projects/share-panel";
import { FieldSettings } from "@/components/tasks/field-settings";
import { LabelSettings } from "@/components/tasks/label-settings";
import { ListSettings } from "@/components/tasks/list-settings";
import { StatusSettings } from "@/components/tasks/status-settings";
import { hasLevel } from "@/lib/permission-levels";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { updateProjectAction } from "@/server/projects/actions";
import {
  getProjectOverview,
  listManagerCandidates,
} from "@/server/projects/queries";
import { listProjectShares } from "@/server/projects/shares";
import { listActiveSpacesWithFolders } from "@/server/spaces/queries";
import { listCopyableFields, listFields } from "@/server/tasks/fields";
import { listLabels } from "@/server/tasks/labels";
import { listWorkflow } from "@/server/tasks/workflow";
import { projectTitle } from "../project-title";
import { PageContainer } from "@/components/app-shell/page-container";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return projectTitle((await params).id, (name) => `Configurações — ${name}`);
}

/**
 * Configurações do projeto: Dados (Editar), Status, Listas, Etiquetas e Campos das tarefas, Gestor e
 * Compartilhamento (Administrar). Em projeto arquivado só resta revogar e restaurar (D6).
 */
export default async function ProjectSettingsPage({ params }: Params) {
  const actor = await requireUser();
  const projectId = routeIdOrNotFound((await params).id);
  const project = await orNotFound(getProjectOverview(actor, projectId));
  const timeZone = actor.organization.timezone;
  // Com acesso mas sem nível suficiente: sem permissão, não 404 (D13).
  if (!project.archived && !canOpenSettings(project)) return <NoPermission />;

  let spaces: ProjectSpaceOption[] = [];
  if (project.canUpdate) {
    spaces = await listActiveSpacesWithFolders(actor);
    // O espaço atual pode estar arquivado (D7): continua como opção, com a pasta atual.
    if (!spaces.some((space) => space.id === project.space.id))
      spaces = [
        {
          id: project.space.id,
          name: `${project.space.name} (arquivado)`,
          folders: project.folder ? [project.folder] : [],
        },
        ...spaces,
      ];
  }

  // Status e listas: Administrar configura; em projeto arquivado, quem administra só consulta.
  const workflowReadOnly = !project.canConfigureTasks;
  const showWorkflow =
    project.canConfigureTasks ||
    (Boolean(project.archived) && hasLevel(project.permission.level, "ADMIN"));

  const [managerCandidates, sharing, workflow, labels, fields, copyable] =
    await Promise.all([
      project.canChangeManager
        ? listManagerCandidates(actor, project.id)
        : null,
      project.canShare || project.canRevoke
        ? listProjectShares(actor, project.id)
        : null,
      showWorkflow ? listWorkflow(actor, project.id) : null,
      showWorkflow ? listLabels(actor, project.id) : null,
      showWorkflow ? listFields(actor, project.id) : null,
      // D29: origens para copiar só para quem configura (projeto ativo).
      project.canConfigureTasks ? listCopyableFields(actor, project.id) : [],
    ]);

  return (
    <PageContainer variant="leitura">
      <div className="grid max-w-3xl gap-8">
        <header className="grid gap-3">
          <Link
            href={`/projetos/${project.id}`}
            className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm underline-offset-4 hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {project.name}
          </Link>
          <h1 className="font-display text-3xl font-semibold break-words">
            Configurações
          </h1>
        </header>
        {project.archived ? (
          <ArchivedBanner archived={project.archived} timeZone={timeZone} />
        ) : null}
        {project.canUpdate ? (
          <section aria-labelledby="config-dados" className="grid gap-4">
            <h2
              id="config-dados"
              className="font-display text-xl font-semibold"
            >
              Dados do projeto
            </h2>
            <ProjectForm
              mode="edit"
              action={updateProjectAction}
              timeZone={timeZone}
              spaces={spaces}
              idPrefix="config-projeto"
              initial={{
                id: project.id,
                version: project.version,
                name: project.name,
                description: project.description,
                objective: project.objective,
                scope: project.scope,
                spaceId: project.space.id,
                folderId: project.folder?.id ?? null,
                plannedStart: project.plannedStart,
                plannedEnd: project.plannedEnd,
                priority: project.priority,
                status: project.status,
              }}
            />
          </section>
        ) : null}
        {workflow ? (
          <>
            <section aria-labelledby="config-status" className="grid gap-4">
              <div className="grid gap-1">
                <h2
                  id="config-status"
                  className="font-display text-xl font-semibold"
                >
                  Status das tarefas
                </h2>
                <p className="text-muted-foreground text-sm">
                  Etapas por que as tarefas passam neste projeto, na ordem em
                  que aparecem.
                </p>
              </div>
              <StatusSettings
                projectId={project.id}
                statuses={workflow.statuses}
                timeZone={timeZone}
                readOnly={workflowReadOnly}
              />
            </section>
            <section aria-labelledby="config-listas" className="grid gap-4">
              <div className="grid gap-1">
                <h2
                  id="config-listas"
                  className="font-display text-xl font-semibold"
                >
                  Listas
                </h2>
                <p className="text-muted-foreground text-sm">
                  Listas organizam as tarefas principais do projeto, como etapas
                  ou frentes de trabalho.
                </p>
              </div>
              <ListSettings
                projectId={project.id}
                lists={workflow.lists}
                timeZone={timeZone}
                readOnly={workflowReadOnly}
              />
            </section>
            {labels ? (
              <section
                aria-labelledby="config-etiquetas"
                className="grid gap-4"
              >
                <div className="grid gap-1">
                  <h2
                    id="config-etiquetas"
                    className="font-display text-xl font-semibold"
                  >
                    Etiquetas
                  </h2>
                  <p className="text-muted-foreground text-sm">
                    Marcam tarefas por tema, cliente ou qualquer critério do
                    projeto, e servem de filtro na lista.
                  </p>
                </div>
                <LabelSettings
                  projectId={project.id}
                  labels={labels}
                  timeZone={timeZone}
                  readOnly={workflowReadOnly}
                />
              </section>
            ) : null}
            {fields ? (
              <section aria-labelledby="config-campos" className="grid gap-4">
                <div className="grid gap-1">
                  <h2
                    id="config-campos"
                    className="font-display text-xl font-semibold"
                  >
                    Campos personalizados
                  </h2>
                  <p className="text-muted-foreground text-sm">
                    Informações próprias deste projeto que cada tarefa pode
                    preencher, como fase, lote ou cliente.
                  </p>
                </div>
                <FieldSettings
                  projectId={project.id}
                  fields={fields}
                  copyable={copyable}
                  timeZone={timeZone}
                  readOnly={workflowReadOnly}
                />
              </section>
            ) : null}
          </>
        ) : null}
        {managerCandidates ? (
          <section
            aria-labelledby="config-gestor-titulo"
            className="grid gap-4"
          >
            <h2
              id="config-gestor-titulo"
              className="font-display text-xl font-semibold"
            >
              Gestor
            </h2>
            <ManagerForm
              projectId={project.id}
              version={project.version}
              currentManager={project.manager.name}
              candidates={managerCandidates}
              timeZone={timeZone}
            />
          </section>
        ) : null}
        {sharing ? (
          <section
            aria-labelledby="config-compartilhamento"
            className="grid gap-4"
          >
            <div className="grid gap-1">
              <h2
                id="config-compartilhamento"
                className="font-display text-xl font-semibold"
              >
                Compartilhamento
              </h2>
              <p className="text-muted-foreground text-sm">
                Vale o maior nível que a pessoa recebe, direto ou por equipe. O
                gestor e a administração têm acesso total.
              </p>
            </div>
            <SharePanel
              projectId={project.id}
              sharing={sharing}
              timeZone={timeZone}
            />
          </section>
        ) : null}
        {project.canArchive || project.canRestore ? (
          <section aria-labelledby="config-arquivamento" className="grid gap-3">
            <h2
              id="config-arquivamento"
              className="font-display text-xl font-semibold"
            >
              Arquivamento
            </h2>
            {project.archived ? (
              <>
                <p className="text-muted-foreground text-sm">
                  Restaurar devolve o projeto à lista padrão e libera a edição.
                </p>
                <RestoreProjectButton
                  projectId={project.id}
                  version={project.version}
                />
              </>
            ) : (
              <>
                <p className="text-muted-foreground text-sm">
                  Arquivar tira o projeto da lista padrão e o deixa somente
                  leitura. Nada é apagado, e é possível restaurar depois.
                </p>
                <ArchiveProjectButton
                  projectId={project.id}
                  version={project.version}
                />
              </>
            )}
          </section>
        ) : null}
      </div>
    </PageContainer>
  );
}

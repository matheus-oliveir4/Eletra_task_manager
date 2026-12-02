import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ProjectsFilters } from "@/components/projects/projects-filters";
import { ProjectsTable } from "@/components/projects/projects-table";
import { Button } from "@/components/ui/button";
import { parseProjectListFilters } from "@/lib/validation/projects";
import { can } from "@/server/authz/policy";
import { requireUser } from "@/server/auth/session";
import { listProjects, PROJECT_LIST_LIMIT } from "@/server/projects/queries";
import { listActiveSpacesWithFolders } from "@/server/spaces/queries";
import { PageContainer } from "@/components/app-shell/page-container";

export const metadata: Metadata = { title: "Projetos" };
// O acesso é calculado a cada requisição (R4); nada desta página vai para cache.
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const actor = await requireUser();
  const filters = parseProjectListFilters(await searchParams);
  const { rows, truncated, spaces } = await listProjects(actor, filters);
  // Criar exige papel que crie projetos e ao menos um espaço ativo (D7).
  const canCreate =
    can(actor, "project.create", { spaceArchived: false }) &&
    (await listActiveSpacesWithFolders(actor)).length > 0;
  const filtered = Boolean(filters.q || filters.spaceId || filters.status);

  return (
    <PageContainer variant="trabalho" className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="font-display text-3xl font-semibold">Projetos</h1>
          <p className="text-muted-foreground">
            Os projetos que você gerencia ou que foram compartilhados com você.
          </p>
        </div>
        {canCreate ? (
          <Button asChild>
            <Link href="/projetos/novo">
              <Plus className="size-4" aria-hidden />
              Novo projeto
            </Link>
          </Button>
        ) : null}
      </header>
      <ProjectsFilters filters={filters} spaces={spaces} />
      {truncated ? (
        <p className="text-muted-foreground text-sm" role="note">
          Mostrando os {PROJECT_LIST_LIMIT} primeiros resultados. Refine a busca
          para ver os demais.
        </p>
      ) : null}
      <ProjectsTable
        rows={rows}
        filtered={filtered}
        archived={filters.archived}
        canCreate={canCreate}
      />
    </PageContainer>
  );
}

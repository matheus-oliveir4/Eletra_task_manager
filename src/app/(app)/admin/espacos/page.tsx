import type { Metadata } from "next";
import { LayoutGrid } from "lucide-react";
import { PageContainer } from "@/components/app-shell/page-container";
import { NoPermission } from "@/components/feedback/no-permission";
import { CreateEntityDialog } from "@/components/org/entity-dialogs";
import { EntityTable } from "@/components/org/entity-table";
import { can } from "@/server/authz/policy";
import { requireUser } from "@/server/auth/session";
import { listSpaces } from "@/server/spaces/queries";

export const metadata: Metadata = { title: "Espaços" };
export const dynamic = "force-dynamic";

export default async function SpacesPage() {
  const actor = await requireUser();
  if (!can(actor, "space.manage")) return <NoPermission />;
  const spaces = await listSpaces(actor);
  const timeZone = actor.organization.timezone;

  return (
    <PageContainer variant="leitura" className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="font-display text-3xl font-semibold">Espaços</h1>
          <p className="text-muted-foreground max-w-prose">
            Organize os projetos por área, com pastas opcionais. Espaços não dão
            acesso: o acesso é dado em cada projeto.
          </p>
        </div>
        <CreateEntityDialog kind="space" timeZone={timeZone} />
      </header>
      <EntityTable
        kind="space"
        label="Espaços"
        countHeader="Pastas"
        timeZone={timeZone}
        rows={spaces.map((space) => ({
          id: space.id,
          name: space.name,
          description: space.description,
          version: space.version,
          inactive: space.archived,
          count: space.folderCount,
        }))}
        empty={{
          icon: LayoutGrid,
          title: "Nenhum espaço ainda",
          description: "Crie o primeiro espaço com o botão Novo espaço.",
        }}
      />
    </PageContainer>
  );
}

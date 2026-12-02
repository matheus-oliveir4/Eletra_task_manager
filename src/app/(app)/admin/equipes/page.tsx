import type { Metadata } from "next";
import { UsersRound } from "lucide-react";
import { NoPermission } from "@/components/feedback/no-permission";
import { CreateEntityDialog } from "@/components/org/entity-dialogs";
import { EntityTable } from "@/components/org/entity-table";
import { can } from "@/server/authz/policy";
import { requireUser } from "@/server/auth/session";
import { listTeams } from "@/server/teams/queries";
import { PageContainer } from "@/components/app-shell/page-container";

export const metadata: Metadata = { title: "Equipes" };
export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const actor = await requireUser();
  if (!can(actor, "team.manage")) return <NoPermission />;
  const teams = await listTeams(actor);
  const timeZone = actor.organization.timezone;

  return (
    <PageContainer variant="leitura" className="grid gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="font-display text-3xl font-semibold">Equipes</h1>
          <p className="text-muted-foreground max-w-prose">
            Agrupe pessoas para compartilhar projetos com todas de uma vez. Uma
            pessoa pode estar em várias equipes.
          </p>
        </div>
        <CreateEntityDialog kind="team" timeZone={timeZone} />
      </header>
      <EntityTable
        kind="team"
        label="Equipes"
        countHeader="Integrantes"
        timeZone={timeZone}
        rows={teams.map((team) => ({
          id: team.id,
          name: team.name,
          description: team.description,
          version: team.version,
          inactive: team.disabled,
          count: team.memberCount,
        }))}
        empty={{
          icon: UsersRound,
          title: "Nenhuma equipe ainda",
          description: "Crie a primeira equipe com o botão Nova equipe.",
        }}
      />
    </PageContainer>
  );
}

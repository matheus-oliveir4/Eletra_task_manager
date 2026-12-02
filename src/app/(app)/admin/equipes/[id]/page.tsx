import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-container";
import { NoPermission } from "@/components/feedback/no-permission";
import { EntityHeader } from "@/components/org/entity-header";
import { TeamMembers } from "@/components/teams/team-members";
import { can } from "@/server/authz/policy";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getTeamDetail } from "@/server/teams/queries";

export const metadata: Metadata = { title: "Equipe" };
export const dynamic = "force-dynamic";

export default async function TeamPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireUser();
  if (!can(actor, "team.manage")) return <NoPermission />;
  const teamId = routeIdOrNotFound((await params).id);
  const team = await orNotFound(getTeamDetail(actor, teamId));

  return (
    <PageContainer variant="leitura" className="grid gap-8">
      <EntityHeader
        kind="team"
        backLabel="Equipes"
        timeZone={actor.organization.timezone}
        entity={{
          id: team.id,
          name: team.name,
          description: team.description,
          version: team.version,
          inactive: team.disabled,
        }}
      />
      <section aria-labelledby="integrantes" className="grid gap-4">
        <div className="grid gap-1">
          <h2 id="integrantes" className="font-display text-xl font-semibold">
            Integrantes
          </h2>
          <p className="text-muted-foreground text-sm">
            Quem está na equipe recebe o acesso dos projetos compartilhados com
            ela.
          </p>
        </div>
        <TeamMembers
          teamId={team.id}
          disabled={team.disabled}
          members={team.members}
          candidates={team.candidates}
        />
      </section>
    </PageContainer>
  );
}

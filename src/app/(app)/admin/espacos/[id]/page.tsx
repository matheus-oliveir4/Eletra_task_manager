import type { Metadata } from "next";
import { NoPermission } from "@/components/feedback/no-permission";
import { EntityHeader } from "@/components/org/entity-header";
import { FolderList } from "@/components/spaces/folder-list";
import { can } from "@/server/authz/policy";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getSpaceDetail } from "@/server/spaces/queries";
import { PageContainer } from "@/components/app-shell/page-container";

export const metadata: Metadata = { title: "Espaço" };
export const dynamic = "force-dynamic";

export default async function SpacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireUser();
  if (!can(actor, "space.manage")) return <NoPermission />;
  const spaceId = routeIdOrNotFound((await params).id);
  const space = await orNotFound(getSpaceDetail(actor, spaceId));
  const timeZone = actor.organization.timezone;

  return (
    <PageContainer variant="leitura" className="grid gap-8">
      <EntityHeader
        kind="space"
        backLabel="Espaços"
        timeZone={timeZone}
        entity={{
          id: space.id,
          name: space.name,
          description: space.description,
          version: space.version,
          inactive: space.archived,
        }}
      />
      <section aria-labelledby="pastas" className="grid gap-4">
        <div className="grid gap-1">
          <h2 id="pastas" className="font-display text-xl font-semibold">
            Pastas
          </h2>
          <p className="text-muted-foreground text-sm">
            Pastas são opcionais e agrupam os projetos dentro do espaço.
          </p>
        </div>
        <FolderList
          spaceId={space.id}
          archived={space.archived}
          folders={space.folders}
          timeZone={timeZone}
        />
      </section>
    </PageContainer>
  );
}

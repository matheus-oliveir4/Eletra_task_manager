import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { EntityRowActions } from "./entity-row-actions";
import { EntityStateBadge } from "./entity-state-badge";
import type { OrgEntity, OrgKind } from "./org-kinds";
import { ORG_KINDS } from "./org-kinds";

/** Cabeçalho das páginas de detalhe de equipe e espaço. */
export function EntityHeader({
  kind,
  entity,
  backLabel,
  timeZone,
}: {
  kind: OrgKind;
  entity: OrgEntity;
  backLabel: string;
  timeZone: string;
}) {
  return (
    <header className="grid gap-3">
      <Link
        href={ORG_KINDS[kind].basePath}
        className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {backLabel}
      </Link>
      <div className="flex items-start justify-between gap-4">
        <div className="grid min-w-0 gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-semibold break-words">
              {entity.name}
            </h1>
            <EntityStateBadge kind={kind} inactive={entity.inactive} />
          </div>
          {entity.description ? (
            <p className="text-muted-foreground max-w-prose whitespace-pre-line">
              {entity.description}
            </p>
          ) : null}
        </div>
        <EntityRowActions kind={kind} entity={entity} timeZone={timeZone} />
      </div>
    </header>
  );
}

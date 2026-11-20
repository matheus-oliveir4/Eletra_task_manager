import "server-only";

type SnapshotSource = {
  name: string;
  description: string | null;
  disabledAt: Date | null;
};

/** Campos auditáveis da equipe. */
export function teamSnapshot(team: SnapshotSource) {
  return {
    name: team.name,
    description: team.description,
    disabled: Boolean(team.disabledAt),
  };
}

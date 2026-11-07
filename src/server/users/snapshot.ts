import "server-only";

type SnapshotSource = {
  name: string;
  displayUsername: string | null;
  role: string;
  status: string;
  contactEmail: string | null;
};

/** Campos auditáveis do usuário. Não inclui senha, e-mail interno nem tokens. */
export function userSnapshot(user: SnapshotSource) {
  return {
    name: user.name,
    matricula: user.displayUsername,
    role: user.role,
    status: user.status,
    contactEmail: user.contactEmail,
  };
}

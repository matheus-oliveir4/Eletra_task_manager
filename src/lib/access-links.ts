export type AccessLinkPurpose = "INVITE" | "PASSWORD_RESET";
export type AccessLinkStoredStatus = "PENDING" | "ACCEPTED" | "REVOKED";
export type AccessLinkStatus = AccessLinkStoredStatus | "EXPIRED";

const HOUR = 60 * 60 * 1000;

export const ACCESS_LINK_TTL_MS: Record<AccessLinkPurpose, number> = {
  INVITE: 7 * 24 * HOUR,
  PASSWORD_RESET: 24 * HOUR,
};

export const LINK_STATUS_LABELS: Record<AccessLinkStatus, string> = {
  PENDING: "Pendente",
  ACCEPTED: "Aceito",
  REVOKED: "Revogado",
  EXPIRED: "Expirado",
};

export const LINK_PURPOSE_LABELS: Record<AccessLinkPurpose, string> = {
  INVITE: "Convite",
  PASSWORD_RESET: "Redefinição de senha",
};

export function linkExpiry(
  purpose: AccessLinkPurpose,
  now: Date = new Date(),
): Date {
  return new Date(now.getTime() + ACCESS_LINK_TTL_MS[purpose]);
}

export function effectiveLinkStatus(
  link: { status: AccessLinkStoredStatus; expiresAt: Date },
  now: Date = new Date(),
): AccessLinkStatus {
  if (link.status === "PENDING" && link.expiresAt.getTime() <= now.getTime())
    return "EXPIRED";
  return link.status;
}

export function accessLinkPath(
  purpose: AccessLinkPurpose,
  token: string,
): string {
  return purpose === "INVITE"
    ? `/convite/${token}`
    : `/redefinir-senha/${token}`;
}

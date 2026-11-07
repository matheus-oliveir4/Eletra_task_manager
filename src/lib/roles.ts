export const ROLES = ["MASTER", "ADMIN", "MEMBER", "GUEST"] as const;
export type Role = (typeof ROLES)[number];

export const ASSIGNABLE_ROLES = ["ADMIN", "MEMBER", "GUEST"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const USER_STATUSES = ["PENDING", "ACTIVE", "DISABLED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  MASTER: "Master",
  ADMIN: "Administrador",
  MEMBER: "Integrante",
  GUEST: "Convidado",
};

export const STATUS_LABELS: Record<UserStatus, string> = {
  PENDING: "Pendente",
  ACTIVE: "Ativo",
  DISABLED: "Desativado",
};

export const PERMISSION_LEVELS = ["VIEW", "COMMENT", "EDIT", "ADMIN"] as const;
export type PermissionLevel = (typeof PERMISSION_LEVELS)[number];

/** Acesso a valores financeiros é concedido à parte do nível operacional. */
export type ProjectPermission = { level: PermissionLevel; finance: boolean };

export function hasLevel(
  granted: PermissionLevel,
  required: PermissionLevel,
): boolean {
  return (
    PERMISSION_LEVELS.indexOf(granted) >= PERMISSION_LEVELS.indexOf(required)
  );
}

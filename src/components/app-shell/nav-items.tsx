import { House, Users, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

/** Só entram itens de seções que já existem. */
export function navItemsFor(options: { canManageUsers: boolean }): NavItem[] {
  const items: NavItem[] = [{ href: "/inicio", label: "Início", icon: House }];
  if (options.canManageUsers)
    items.push({ href: "/admin/usuarios", label: "Usuários", icon: Users });
  return items;
}

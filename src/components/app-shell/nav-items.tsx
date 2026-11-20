import {
  House,
  LayoutGrid,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export type NavPermissions = {
  canManageUsers: boolean;
  /** Equipes e espaços (team.manage e space.manage). */
  canManageOrg?: boolean;
};

export function navItemsFor(options: NavPermissions): NavItem[] {
  const items: NavItem[] = [{ href: "/inicio", label: "Início", icon: House }];
  if (options.canManageUsers)
    items.push({ href: "/admin/usuarios", label: "Usuários", icon: Users });
  if (options.canManageOrg)
    items.push(
      { href: "/admin/equipes", label: "Equipes", icon: UsersRound },
      { href: "/admin/espacos", label: "Espaços", icon: LayoutGrid },
    );
  return items;
}

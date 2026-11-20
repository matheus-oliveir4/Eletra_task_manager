import {
  FolderKanban,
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
  const items: NavItem[] = [
    { href: "/inicio", label: "Início", icon: House },
    // Todos veem Projetos; a lista mostra só os projetos com acesso (R5).
    { href: "/projetos", label: "Projetos", icon: FolderKanban },
  ];
  if (options.canManageUsers)
    items.push({ href: "/admin/usuarios", label: "Usuários", icon: Users });
  if (options.canManageOrg)
    items.push(
      { href: "/admin/equipes", label: "Equipes", icon: UsersRound },
      { href: "/admin/espacos", label: "Espaços", icon: LayoutGrid },
    );
  return items;
}

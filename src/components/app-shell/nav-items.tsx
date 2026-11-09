import { House, Users, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

/** "Usuários" aponta para /admin/usuarios, que nasce na Tarefa 15 (até lá a rota responde 404). */
export function navItemsFor(options: { canManageUsers: boolean }): NavItem[] {
  const items: NavItem[] = [{ href: "/inicio", label: "Início", icon: House }];
  if (options.canManageUsers)
    items.push({ href: "/admin/usuarios", label: "Usuários", icon: Users });
  return items;
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { navItemsFor, type NavPermissions } from "./nav-items";

/**
 * `collapsed` mostra só os ícones (barra lateral recolhida): o nome fica em `sr-only` no próprio link e num
 * `Tooltip` à direita. Precisa de um `TooltipProvider` acima (o `SidebarFrame` monta um).
 */
export function SidebarNav({
  canManageUsers,
  canManageOrg = false,
  collapsed = false,
  onNavigate,
}: NavPermissions & { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const items = navItemsFor({ canManageUsers, canManageOrg });
  return (
    <nav aria-label="Principal">
      <ul className="grid gap-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          const link = (
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-10 items-center rounded-md text-sm font-medium whitespace-nowrap transition-colors",
                collapsed ? "size-10 justify-center" : "gap-3 px-3",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {collapsed ? <span className="sr-only">{label}</span> : label}
            </Link>
          );
          return (
            <li key={href}>
              {collapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {label}
                  </TooltipContent>
                </Tooltip>
              ) : (
                link
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

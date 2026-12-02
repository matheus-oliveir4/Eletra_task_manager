"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useState } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { prefCookie, SIDEBAR_COOKIE, type SidebarState } from "@/lib/ui-prefs";
import { cn } from "@/lib/utils";
import type { NavPermissions } from "./nav-items";
import { SidebarNav } from "./sidebar-nav";

const SIDEBAR_ID = "barra-lateral";

/**
 * Barra lateral do desktop (a partir de `md`): 256 px aberta, 56 px recolhida (só ícones). O estado inicial
 * vem do cookie lido no servidor, para o primeiro render já sair na largura certa; cada troca grava o cookie.
 */
export function SidebarFrame({
  initialState,
  canManageUsers,
  canManageOrg = false,
}: NavPermissions & { initialState: SidebarState }) {
  const [state, setState] = useState(initialState);
  const collapsed = state === "recolhida";
  const toggleLabel = collapsed
    ? "Expandir barra lateral"
    : "Recolher barra lateral";
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  function toggle() {
    const next: SidebarState = collapsed ? "aberta" : "recolhida";
    setState(next);
    document.cookie = prefCookie(SIDEBAR_COOKIE, next);
  }

  return (
    <TooltipProvider>
      <aside
        id={SIDEBAR_ID}
        data-state={state}
        className={cn(
          "bg-sidebar border-sidebar-border hidden shrink-0 overflow-hidden border-r motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-out md:flex md:flex-col",
          collapsed ? "w-14" : "w-64",
        )}
      >
        <div
          className={cn(
            "flex h-16 items-center gap-2",
            collapsed ? "justify-center" : "px-5",
          )}
        >
          <LogoMark className="h-8 w-auto shrink-0" />
          {collapsed ? null : (
            <span className="font-display text-lg font-semibold whitespace-nowrap">
              Task Manager
            </span>
          )}
        </div>
        <div className={cn("grid gap-2 py-2", collapsed ? "px-2" : "px-3")}>
          <SidebarNav
            canManageUsers={canManageUsers}
            canManageOrg={canManageOrg}
            collapsed={collapsed}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                aria-label={toggleLabel}
                aria-expanded={!collapsed}
                aria-controls={SIDEBAR_ID}
                onClick={toggle}
                className={cn(
                  "text-sidebar-foreground size-10",
                  collapsed ? "justify-self-center" : "justify-self-start",
                )}
              >
                <ToggleIcon className="size-4" aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              {toggleLabel}
            </TooltipContent>
          </Tooltip>
        </div>
      </aside>
    </TooltipProvider>
  );
}

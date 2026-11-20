"use client";

import { Menu } from "lucide-react";
import { useState } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { NavPermissions } from "./nav-items";
import { SidebarNav } from "./sidebar-nav";

export function MobileNav({
  canManageUsers,
  canManageOrg = false,
}: NavPermissions) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Abrir menu"
        >
          <Menu className="size-5" aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="bg-sidebar w-72">
        <SheetHeader>
          <SheetTitle className="font-display flex items-center gap-2">
            <LogoMark className="h-7 w-auto" alt="" /> Eletra Task Manager
          </SheetTitle>
          <SheetDescription className="sr-only">
            Navegação principal
          </SheetDescription>
        </SheetHeader>
        <div className="px-4">
          <SidebarNav
            canManageUsers={canManageUsers}
            canManageOrg={canManageOrg}
            onNavigate={() => setOpen(false)}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

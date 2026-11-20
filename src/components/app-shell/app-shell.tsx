import { LogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { TimeZoneNotice } from "@/components/time-zone-notice";
import { ROLE_LABELS } from "@/lib/roles";
import type { CurrentUser } from "@/server/auth/session";
import { MobileNav } from "./mobile-nav";
import type { NavPermissions } from "./nav-items";
import { SidebarNav } from "./sidebar-nav";
import { UserMenu } from "./user-menu";

export function AppShell({
  user,
  canManageUsers,
  canManageOrg = false,
  children,
}: NavPermissions & {
  user: CurrentUser;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh">
      <aside className="bg-sidebar border-sidebar-border hidden w-64 shrink-0 border-r md:flex md:flex-col">
        <div className="flex h-16 items-center gap-2 px-5">
          <LogoMark className="h-8 w-auto" />
          <span className="font-display text-lg font-semibold">
            Task Manager
          </span>
        </div>
        <div className="px-3 py-2">
          <SidebarNav
            canManageUsers={canManageUsers}
            canManageOrg={canManageOrg}
          />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/95 sticky top-0 z-30 flex h-16 items-center gap-2 border-b px-3 backdrop-blur md:px-6">
          <MobileNav
            canManageUsers={canManageUsers}
            canManageOrg={canManageOrg}
          />
          <div className="min-w-0 flex-1">
            <TimeZoneNotice orgTimeZone={user.organization.timezone} />
          </div>
          <ThemeToggle />
          <UserMenu
            name={user.name}
            matricula={user.displayUsername}
            roleLabel={ROLE_LABELS[user.role]}
          />
        </header>
        <main
          id="conteudo"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none md:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

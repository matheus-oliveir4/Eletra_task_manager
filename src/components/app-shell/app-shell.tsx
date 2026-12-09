import { ThemeToggle } from "@/components/theme/theme-toggle";
import { TimeZoneNotice } from "@/components/time-zone-notice";
import { ROLE_LABELS } from "@/lib/roles";
import type { SidebarState } from "@/lib/ui-prefs";
import type { CurrentUser } from "@/server/auth/session";
import { CommandPalette } from "./command-palette";
import { MobileNav } from "./mobile-nav";
import type { NavPermissions } from "./nav-items";
import { SidebarFrame } from "./sidebar-frame";
import { UserMenu } from "./user-menu";

export function AppShell({
  user,
  canManageUsers,
  canManageOrg = false,
  sidebar = "aberta",
  children,
}: NavPermissions & {
  user: CurrentUser;
  /** Estado inicial da barra lateral, lido do cookie no servidor. */
  sidebar?: SidebarState;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh">
      <SidebarFrame
        initialState={sidebar}
        canManageUsers={canManageUsers}
        canManageOrg={canManageOrg}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/95 sticky top-0 z-30 flex h-16 items-center gap-2 border-b px-3 backdrop-blur md:px-6">
          <MobileNav
            canManageUsers={canManageUsers}
            canManageOrg={canManageOrg}
          />
          <div className="min-w-0 flex-1">
            <TimeZoneNotice orgTimeZone={user.organization.timezone} />
          </div>
          <CommandPalette />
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
          className="w-full min-w-0 flex-1 px-4 py-6 outline-none md:px-6"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

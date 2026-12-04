import { DensityProvider } from "@/components/tasks/density-scope";
import { AppShell } from "@/components/app-shell/app-shell";
import { requireUser } from "@/server/auth/session";
import { can } from "@/server/authz/policy";
import { getUiPrefs } from "@/server/ui-prefs";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, prefs] = await Promise.all([requireUser(), getUiPrefs()]);
  return (
    <DensityProvider initial={prefs.densidade}>
      <AppShell
        user={user}
        canManageUsers={can(user, "user.list")}
        canManageOrg={can(user, "team.manage")}
        sidebar={prefs.barra}
      >
        {children}
      </AppShell>
    </DensityProvider>
  );
}

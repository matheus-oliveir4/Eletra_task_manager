import { AppShell } from "@/components/app-shell/app-shell";
import { requireUser } from "@/server/auth/session";
import { can } from "@/server/authz/policy";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  return (
    <AppShell
      user={user}
      canManageUsers={can(user, "user.list")}
      canManageOrg={can(user, "team.manage")}
    >
      {children}
    </AppShell>
  );
}

import type { Metadata } from "next";
import { ChangePasswordForm } from "@/components/profile/change-password-form";
import { ProfileForm } from "@/components/profile/profile-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ROLE_LABELS } from "@/lib/roles";
import { requireUser } from "@/server/auth/session";
import { PageContainer } from "@/components/app-shell/page-container";

export const metadata: Metadata = { title: "Meu perfil" };
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireUser();
  return (
    <PageContainer variant="leitura" className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-display text-3xl font-semibold">Meu perfil</h1>
        <p className="text-muted-foreground">
          {user.displayUsername ? (
            <>
              Matrícula{" "}
              <span className="tabular-nums">{user.displayUsername}</span>{" "}
              ·{" "}
            </>
          ) : null}
          {ROLE_LABELS[user.role]}
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="font-display text-lg">Dados pessoais</h2>
          </CardTitle>
          <CardDescription>
            A matrícula e o papel são alterados por um administrador.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm name={user.name} version={user.version} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="font-display text-lg">Senha</h2>
          </CardTitle>
          <CardDescription>
            Ao trocar a senha, suas outras sessões são encerradas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm username={user.displayUsername} />
        </CardContent>
      </Card>
    </PageContainer>
  );
}

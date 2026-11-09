import type { Metadata } from "next";
import { AccessLinkPage } from "@/components/auth/access-link-page";

export const metadata: Metadata = {
  title: "Redefinir senha",
  referrer: "strict-origin",
};
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <AccessLinkPage
      purpose="PASSWORD_RESET"
      rawToken={token}
      title="Redefina sua senha"
      submitLabel="Salvar nova senha e entrar"
    />
  );
}

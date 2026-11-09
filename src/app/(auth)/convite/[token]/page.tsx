import type { Metadata } from "next";
import { AccessLinkPage } from "@/components/auth/access-link-page";

export const metadata: Metadata = {
  title: "Ativar conta",
  referrer: "strict-origin",
};
export const dynamic = "force-dynamic";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <AccessLinkPage
      purpose="INVITE"
      rawToken={token}
      title="Ative sua conta"
      submitLabel="Definir senha e entrar"
    />
  );
}

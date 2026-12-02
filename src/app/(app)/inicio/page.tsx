import { FolderKanban, UserRound, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/app-shell/page-container";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { can } from "@/server/authz/policy";

export const metadata: Metadata = { title: "Início" };
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireUser();
  const firstName = user.name.split(" ")[0];
  const shortcuts = [
    {
      href: "/projetos",
      title: "Projetos",
      description: "Veja os projetos a que você tem acesso.",
      icon: FolderKanban,
    },
    {
      href: "/perfil",
      title: "Meu perfil",
      description: "Atualize seu nome e sua senha.",
      icon: UserRound,
    },
    ...(can(user, "user.list")
      ? [
          {
            href: "/admin/usuarios",
            title: "Usuários",
            description: "Cadastre pessoas e gere links de acesso.",
            icon: Users,
          },
        ]
      : []),
  ];
  return (
    <PageContainer variant="trabalho" className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="font-display text-3xl font-semibold">
          Olá, {firstName}
        </h1>
        <p className="text-muted-foreground">
          Bem-vindo ao Eletra Task Manager, da {user.organization.name}.
        </p>
      </header>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shortcuts.map(({ href, title, description, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="group block rounded-xl">
              <Card className="group-hover:border-primary h-full transition-colors">
                <CardHeader>
                  <Icon className="text-primary size-6" aria-hidden />
                  <CardTitle>
                    <h2 className="font-display text-lg">{title}</h2>
                  </CardTitle>
                  <CardDescription>{description}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </PageContainer>
  );
}

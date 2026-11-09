import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/server/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ senha?: string | string[] }>;
}) {
  if (await getCurrentUser()) redirect("/inicio");
  const { senha } = await searchParams;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="font-display text-2xl">Entrar</h1>
        </CardTitle>
        <CardDescription>Use sua matrícula e senha.</CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm passwordJustSet={senha === "definida"} />
      </CardContent>
    </Card>
  );
}

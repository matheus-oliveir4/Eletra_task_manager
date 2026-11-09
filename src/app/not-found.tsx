import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NotFound() {
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="mx-auto grid min-h-dvh max-w-md content-center justify-items-center gap-3 px-4 text-center outline-none"
    >
      <p className="text-primary font-display text-5xl font-bold">404</p>
      <h1 className="font-display text-xl font-semibold">
        Página não encontrada
      </h1>
      <p className="text-muted-foreground">
        O endereço pode estar errado ou a página não existe mais.
      </p>
      <Button asChild>
        <Link href="/inicio">Ir para o início</Link>
      </Button>
    </main>
  );
}

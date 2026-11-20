import Link from "next/link";
import { Button } from "@/components/ui/button";

/** 404 do projeto dentro do shell: mesma mensagem da 404 global, sem revelar se o projeto existe. */
export default function ProjectNotFound() {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-3 py-16 text-center">
      <p className="text-primary font-display text-5xl font-bold">404</p>
      <h1 className="font-display text-xl font-semibold">
        Página não encontrada
      </h1>
      <p className="text-muted-foreground">
        O endereço pode estar errado ou a página não existe mais.
      </p>
      <Button asChild>
        <Link href="/projetos">Ir para Projetos</Link>
      </Button>
    </div>
  );
}

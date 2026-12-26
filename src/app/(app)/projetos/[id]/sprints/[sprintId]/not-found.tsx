import Link from "next/link";
import { Button } from "@/components/ui/button";

/** 404 da sprint: a mesma resposta para inexistente, de outro projeto ou sem acesso. */
export default function SprintNotFound() {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-3 py-16 text-center">
      <p className="text-primary font-display text-5xl font-bold">404</p>
      <h1 className="font-display text-xl font-semibold">
        Sprint não encontrada
      </h1>
      <p className="text-muted-foreground">
        O endereço pode estar errado, a sprint pode ser de outro projeto ou você
        não tem acesso a ela.
      </p>
      <Button asChild>
        <Link href="/projetos">Ir para Projetos</Link>
      </Button>
    </div>
  );
}

"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Erros fora de (app): o layout raiz não tem main, então esta página traz o seu. */
export default function RootError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="mx-auto grid min-h-dvh max-w-md content-center justify-items-center gap-3 px-4 text-center outline-none"
    >
      <CircleAlert className="text-destructive size-10" aria-hidden />
      <h1 className="font-display text-xl font-semibold">Algo deu errado</h1>
      <p role="alert" className="text-muted-foreground">
        Não foi possível carregar esta página. Tente novamente.
      </p>
      <Button onClick={() => retry()}>Tentar novamente</Button>
    </main>
  );
}

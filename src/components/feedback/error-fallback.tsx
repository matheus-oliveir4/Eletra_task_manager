"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Corpo comum das páginas de erro. Não recebe nem exibe error.message ou digest. */
export function ErrorFallback({ retry }: { retry: () => void }) {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-3 px-4 py-16 text-center">
      <CircleAlert className="text-destructive size-10" aria-hidden />
      <h1 className="font-display text-xl font-semibold">Algo deu errado</h1>
      <p role="alert" className="text-muted-foreground">
        Não foi possível carregar esta página. Tente novamente.
      </p>
      <Button onClick={() => retry()}>Tentar novamente</Button>
    </div>
  );
}

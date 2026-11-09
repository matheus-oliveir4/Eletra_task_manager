"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Não exibe error.message: o texto interno não deve chegar à pessoa usuária. */
export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-auto grid max-w-md justify-items-center gap-3 py-16 text-center"
    >
      <CircleAlert className="text-destructive size-10" aria-hidden />
      <h1 className="font-display text-xl font-semibold">Algo deu errado</h1>
      <p className="text-muted-foreground">
        Não foi possível carregar esta página. Tente novamente.
      </p>
      <Button onClick={reset}>Tentar novamente</Button>
    </div>
  );
}

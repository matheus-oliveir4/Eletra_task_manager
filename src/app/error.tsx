"use client";

import { ErrorFallback } from "@/components/feedback/error-fallback";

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
      className="grid min-h-dvh content-center outline-none"
    >
      <ErrorFallback retry={retry} />
    </main>
  );
}

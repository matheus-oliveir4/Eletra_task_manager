"use client";

import "./globals.css";
import { ErrorFallback } from "@/components/feedback/error-fallback";

/** Substitui o layout raiz quando ele próprio falha: precisa de html e body. Sem next/font nem tema. */
export default function GlobalError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body className="bg-background text-foreground font-sans antialiased">
        <title>Algo deu errado · Eletra Task Manager</title>
        <main
          id="conteudo"
          tabIndex={-1}
          className="grid min-h-dvh content-center outline-none"
        >
          <ErrorFallback retry={retry} />
        </main>
      </body>
    </html>
  );
}

"use client";

import "./globals.css";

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
          className="mx-auto grid min-h-dvh max-w-md content-center justify-items-center gap-3 px-4 text-center outline-none"
        >
          <h1 className="text-xl font-semibold">Algo deu errado</h1>
          <p role="alert" className="text-muted-foreground">
            Não foi possível carregar o aplicativo. Tente novamente.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="bg-primary text-primary-foreground min-h-10 rounded-md px-4 text-sm font-medium"
          >
            Tentar novamente
          </button>
        </main>
      </body>
    </html>
  );
}

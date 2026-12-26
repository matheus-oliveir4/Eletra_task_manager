"use client";

import { useParams } from "next/navigation";
import { ErrorFallback } from "@/components/feedback/error-fallback";

/** Já está dentro do main do AppShell. Oferece a volta ao projeto, que fica fora da rota com erro. */
export default function RouteError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const { id } = useParams<{ id: string }>();
  return (
    <ErrorFallback
      retry={retry}
      back={{ href: `/projetos/${id}`, label: "Voltar ao projeto" }}
    />
  );
}

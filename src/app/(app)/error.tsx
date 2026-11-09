"use client";

import { ErrorFallback } from "@/components/feedback/error-fallback";

/** Já está dentro do main do AppShell, por isso não traz main próprio. */
export default function AppError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <ErrorFallback retry={retry} />;
}

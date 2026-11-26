"use client";

import { CircleAlert, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import type { ConflictInfo } from "@/lib/form-state";

/** Aviso de conflito de edição (AC-20): quem alterou, quando, e como carregar a versão atual. */
export function ConflictAlert({
  conflict,
  subject,
  timeZone,
}: {
  conflict: ConflictInfo;
  /** Frase com o gênero certo, ex.: "Este status foi alterado", "Esta lista foi alterada". */
  subject: string;
  timeZone: string;
}) {
  const router = useRouter();
  return (
    <Alert
      variant="destructive"
      role="alert"
      tabIndex={-1}
      data-form-message
      className="focus-visible:ring-destructive/30 outline-none focus-visible:ring-3"
    >
      <CircleAlert aria-hidden />
      <AlertDescription className="grid gap-2">
        <span>
          {subject} por {conflict.by ?? "outra pessoa"}
          {conflict.at ? ` em ${formatDateTime(conflict.at, timeZone)}` : ""}. O
          que você digitou foi mantido.
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => router.refresh()}
        >
          <RefreshCw className="size-4" aria-hidden />
          Carregar a versão atual
        </Button>
      </AlertDescription>
    </Alert>
  );
}

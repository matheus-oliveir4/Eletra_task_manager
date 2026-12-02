"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/form-state";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/**
 * Ação reversível de um clique (arquivar, restaurar, desativar), sem diálogo: o resultado vira toast e
 * o conflito recarrega a página para mostrar a versão atual.
 */
export function IconActionForm({
  action,
  fields,
  label,
  icon,
}: {
  action: Action;
  /** Campos ocultos enviados (ids, versão, valor novo). */
  fields: Record<string, string | number>;
  label: string;
  icon: ReactNode;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useSafeAction(action);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    if (state.status === "error") {
      toast.error(state.message);
      if (state.conflict) router.refresh();
    }
  }, [state, router]);
  return (
    <form action={formAction}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button
        type="submit"
        variant="ghost"
        size="icon"
        // `disabled` tiraria o foco do botão durante o envio; o clique repetido é ignorado.
        className="aria-disabled:opacity-50"
        aria-disabled={pending || undefined}
        onClick={(event) => {
          if (pending) event.preventDefault();
        }}
        aria-label={label}
        title={label}
      >
        {icon}
      </Button>
    </form>
  );
}

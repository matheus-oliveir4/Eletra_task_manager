"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { useSafeAction } from "@/components/forms/use-safe-action";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/form-state";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

function moved(ids: string[], index: number, offset: -1 | 1): string[] {
  const order = [...ids];
  [order[index], order[index + offset]] = [order[index + offset], order[index]];
  return order;
}

/**
 * Subir e descer um item (D10), por teclado ou toque, sem arrastar. Cada botão envia a ordem esperada
 * (a que a tela mostra) e a nova; se alguém mudou antes, o servidor responde com conflito.
 */
export function ReorderButtons({
  action,
  scope,
  ids,
  index,
  name,
}: {
  action: Action;
  /** Campo que identifica o conjunto reordenado: o projeto (status, listas) ou a tarefa (checklist). */
  scope: { name: "projectId" | "taskId"; id: string };
  ids: string[];
  index: number;
  name: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useSafeAction(action);
  useEffect(() => {
    if (state.status !== "error") return;
    toast.error(state.message);
    if (state.conflict) router.refresh();
  }, [state, router]);
  const expected = ids.join(",");
  return (
    <form action={formAction} className="flex gap-1">
      <input type="hidden" name={scope.name} value={scope.id} />
      <input type="hidden" name="expected" value={expected} />
      <Button
        type="submit"
        name="order"
        value={index > 0 ? moved(ids, index, -1).join(",") : expected}
        variant="ghost"
        size="icon"
        disabled={pending || index === 0}
        aria-label={`Subir ${name}`}
      >
        <ArrowUp className="size-4" aria-hidden />
      </Button>
      <Button
        type="submit"
        name="order"
        value={
          index < ids.length - 1 ? moved(ids, index, 1).join(",") : expected
        }
        variant="ghost"
        size="icon"
        disabled={pending || index === ids.length - 1}
        aria-label={`Descer ${name}`}
      >
        <ArrowDown className="size-4" aria-hidden />
      </Button>
    </form>
  );
}

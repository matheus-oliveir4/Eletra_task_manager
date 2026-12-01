"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useRef } from "react";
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
 * Depois de mover, o foco volta ao mesmo botão do item (ou ao oposto, se ele chegou à ponta) e a nova
 * posição é anunciada (toast, em região viva): mover o item no DOM tira o foco dele.
 */
export function ReorderButtons({
  action,
  scope,
  extra,
  ids,
  index,
  name,
}: {
  action: Action;
  /** Campo que identifica o conjunto reordenado: o projeto (status, listas) ou a tarefa (checklist). */
  scope: { name: "projectId" | "taskId"; id: string };
  /** Campos ocultos a mais (as opções de um campo levam também o `fieldId`). */
  extra?: Record<string, string>;
  ids: string[];
  index: number;
  name: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useSafeAction(action);
  const upRef = useRef<HTMLButtonElement>(null);
  const downRef = useRef<HTMLButtonElement>(null);
  const moving = useRef<"up" | "down" | null>(null);
  const lastIndex = useRef(index);
  const isFirst = index === 0;
  const isLast = index === ids.length - 1;

  useEffect(() => {
    if (state.status !== "error") return;
    moving.current = null;
    toast.error(state.message);
    if (state.conflict) router.refresh();
  }, [state, router]);

  // Só a mudança de posição do item devolve o foco e anuncia.
  useEffect(() => {
    if (lastIndex.current === index) return;
    lastIndex.current = index;
    const direction = moving.current;
    if (!direction) return;
    moving.current = null;
    const same = direction === "up" ? upRef : downRef;
    const opposite = direction === "up" ? downRef : upRef;
    const atEdge = direction === "up" ? isFirst : isLast;
    (atEdge ? opposite : same).current?.focus();
    toast.success(
      `${name} movido para a posição ${index + 1} de ${ids.length}.`,
    );
  });

  const expected = ids.join(",");
  function start(event: MouseEvent, direction: "up" | "down") {
    if (pending) {
      event.preventDefault();
      return;
    }
    moving.current = direction;
  }
  return (
    <form action={formAction} className="flex gap-1">
      <input type="hidden" name={scope.name} value={scope.id} />
      {Object.entries(extra ?? {}).map(([field, value]) => (
        <input key={field} type="hidden" name={field} value={value} />
      ))}
      <input type="hidden" name="expected" value={expected} />
      <Button
        ref={upRef}
        type="submit"
        name="order"
        value={isFirst ? expected : moved(ids, index, -1).join(",")}
        variant="ghost"
        size="icon"
        className="aria-disabled:opacity-50"
        disabled={isFirst}
        aria-disabled={pending || undefined}
        onClick={(event) => start(event, "up")}
        aria-label={`Subir ${name}`}
      >
        <ArrowUp className="size-4" aria-hidden />
      </Button>
      <Button
        ref={downRef}
        type="submit"
        name="order"
        value={isLast ? expected : moved(ids, index, 1).join(",")}
        variant="ghost"
        size="icon"
        className="aria-disabled:opacity-50"
        disabled={isLast}
        aria-disabled={pending || undefined}
        onClick={(event) => start(event, "down")}
        aria-label={`Descer ${name}`}
      >
        <ArrowDown className="size-4" aria-hidden />
      </Button>
    </form>
  );
}

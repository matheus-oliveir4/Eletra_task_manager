"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useSafeAction } from "@/components/forms/use-safe-action";
import type { FormState } from "@/lib/form-state";

/**
 * Action disparada sem formulário (quadro e edição na célula): sucesso e recusa viram aviso do `sonner`; conflito
 * recarrega a versão atual. O aviso sai aqui, onde o resultado é conhecido, mesmo que quem chamou já tenha saído
 * da tela. Chamar dentro de `startTransition`.
 */
export function useToastAction(
  action: (state: FormState, data: FormData) => Promise<FormState>,
  failureMessage: string,
) {
  const router = useRouter();
  const [state, formAction, pending] = useSafeAction(async (previous, data) => {
    let result;
    try {
      result = await action(previous, data);
    } catch (error) {
      toast.error(failureMessage);
      throw error;
    }
    if (result.status === "success") toast.success(result.message);
    else if (result.status === "error") {
      toast.error(result.message);
      if (result.conflict) router.refresh();
    }
    return result;
  });
  // O estado serve a quem precisa da confirmação de D24.
  return [formAction, pending, state] as const;
}

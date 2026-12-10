"use client";

import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import type { FormState } from "@/lib/form-state";

/**
 * Campo de data que grava sozinho (R1): Enter ou sair do campo gravam, Esc volta ao valor gravado. Enquanto há
 * mudança, `data-edicao` avisa o painel de que o Esc é do campo. `onClose` recebe se o foco deve voltar.
 */
export function useDateDraft(
  value: string,
  onSave: (next: string) => void,
  onClose?: (refocus: boolean) => void,
) {
  const ref = useRef<HTMLInputElement>(null);

  // O valor gravado mudou (resposta do servidor ou recusa): o campo acompanha.
  useEffect(() => {
    if (!ref.current) return;
    ref.current.value = value;
    ref.current.removeAttribute("data-edicao");
  }, [value]);

  function restore(input: HTMLInputElement) {
    input.value = value;
    input.removeAttribute("data-edicao");
  }

  function commit(input: HTMLInputElement) {
    // Data pela metade chega como vazia: gravar apagaria o vencimento.
    if (input.validity.badInput) restore(input);
    input.removeAttribute("data-edicao");
    if (input.value !== value) onSave(input.value);
  }

  return {
    ref,
    defaultValue: value,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      input.toggleAttribute("data-edicao", input.value !== value);
    },
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      commit(event.currentTarget);
      onClose?.(false);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Enter" && event.key !== "Escape") return;
      event.preventDefault();
      if (event.key === "Enter") commit(event.currentTarget);
      else restore(event.currentTarget);
      onClose?.(true);
    },
  };
}

/** D24: a resposta que pede confirmação, até a pessoa fechar o diálogo; outra resposta abre de novo. */
export function useDateImpact(state: FormState) {
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const impact =
    state.status === "needs_confirmation" && state !== dismissed ? state : null;
  return {
    impact,
    /** Vencimento que o servidor recusou sem a confirmação. */
    pendingDate: impact?.values?.dueDate,
    close: () => setDismissed(state),
  };
}

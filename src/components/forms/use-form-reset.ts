"use client";

import { type RefObject, useEffect, useRef } from "react";

type FormControl = HTMLInputElement | HTMLButtonElement;

/**
 * Limpeza do formulário com o comportamento dos controles nativos. O React 19 limpa o formulário depois de
 * cada action; o Radix (Select e Checkbox) volta então ao valor de quando montou e avisa a mudança como se
 * fosse da pessoa, o que desfaz valores devolvidos pelo servidor e reenvia formulários que salvam ao mudar.
 *
 * O ouvinte fica na captura do documento, para rodar antes do ouvinte do Radix no formulário: chama
 * `onReset` (que lê o valor inicial atual do DOM, já gravado pelo React antes da limpeza) e liga
 * `resetting` até o fim do evento, para quem usa ignorar as mudanças que o Radix disparar nesse meio-tempo.
 */
export function useFormReset(
  ref: RefObject<FormControl | null>,
  onReset: () => void,
) {
  const resetting = useRef(false);
  const onResetRef = useRef(onReset);
  useEffect(() => {
    onResetRef.current = onReset;
  });
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const listener = (event: Event) => {
      if (event.target !== form) return;
      resetting.current = true;
      onResetRef.current();
      queueMicrotask(() => {
        resetting.current = false;
      });
    };
    const doc = form.ownerDocument;
    doc.addEventListener("reset", listener, true);
    return () => doc.removeEventListener("reset", listener, true);
  }, [ref]);
  return resetting;
}

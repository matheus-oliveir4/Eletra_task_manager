"use client";

import { useEffect, type RefObject } from "react";

/**
 * Foca o primeiro campo inválido ou, na falta dele, a mensagem geral de erro.
 * `failure` deve ser um objeto novo a cada falha (ou null); o efeito roda quando ele muda.
 */
export function useFocusFirstError(
  formRef: RefObject<HTMLFormElement | null>,
  failure: object | null,
) {
  useEffect(() => {
    if (!failure) return;
    const target =
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      formRef.current?.querySelector<HTMLElement>("[data-form-message]");
    target?.focus();
  }, [formRef, failure]);
}

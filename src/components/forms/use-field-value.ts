"use client";

import { useRef, useState } from "react";
import { type FieldOption, initialValue, resolveValue } from "./field-value";
import { useFormReset } from "./use-form-reset";

/** Mesmo formato do evento do `<select>` nativo, para os usos com `event.target.value`. */
export type FieldChange = { target: { value: string } };

/**
 * Valor de um campo de seleção custom, com o comportamento do `<select>` nativo:
 * controlado quando recebe `value`; senão começa no `defaultValue` (ou na primeira opção habilitada),
 * acompanha um `defaultValue` novo (valores devolvidos pelo servidor) e volta a ele quando o formulário é
 * limpo (o React 19 limpa o formulário depois de uma action), sem avisar mudança. Valor fora das
 * opções vira a primeira
 * opção habilitada, como no nativo.
 */
export function useFieldValue({
  value,
  defaultValue,
  options,
  onChange,
}: {
  value?: string;
  defaultValue?: string;
  options: FieldOption[];
  onChange?: (event: FieldChange) => void;
}) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState(() => initialValue(defaultValue, options));
  const [seenDefault, setSeenDefault] = useState(defaultValue);
  if (defaultValue !== seenDefault) {
    setSeenDefault(defaultValue);
    setInner(initialValue(defaultValue, options));
  }

  // O valor inicial atual vai no campo oculto (`data-default`), que o React grava antes de limpar o
  // formulário; a limpeza lê de lá em vez de um ref atualizado só depois, nos efeitos.
  const inputRef = useRef<HTMLInputElement>(null);
  const resetting = useFormReset(inputRef, () =>
    setInner(inputRef.current?.dataset.default ?? ""),
  );

  const current = resolveValue(controlled ? value : inner, options);
  const setCurrent = (next: string) => {
    if (resetting.current) return;
    if (!controlled) setInner(next);
    onChange?.({ target: { value: next } });
  };
  const resetDefault = initialValue(defaultValue, options);
  return { current, setCurrent, inputRef, resetDefault };
}

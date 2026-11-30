"use client";

import { useEffect, useRef, useState } from "react";
import { type FieldOption, initialValue, resolveValue } from "./field-value";

/** Mesmo formato do evento do `<select>` nativo, para os usos com `event.target.value`. */
export type FieldChange = { target: { value: string } };

/**
 * Valor de um campo de seleção custom, com o comportamento do `<select>` nativo:
 * controlado quando recebe `value`; senão começa no `defaultValue` (ou na primeira opção habilitada),
 * acompanha um `defaultValue` novo (valores devolvidos pelo servidor) e volta a ele quando o formulário é
 * limpo (o React 19 limpa o formulário depois de uma action). Valor fora das opções vira a primeira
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

  const inputRef = useRef<HTMLInputElement>(null);
  const resetValue = useRef(inner);
  useEffect(() => {
    resetValue.current = initialValue(defaultValue, options);
  }, [defaultValue, options]);
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const onReset = () => setInner(resetValue.current);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const current = resolveValue(controlled ? value : inner, options);
  const setCurrent = (next: string) => {
    if (!controlled) setInner(next);
    onChange?.({ target: { value: next } });
  };
  return { current, setCurrent, inputRef };
}

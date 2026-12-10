"use client";

import { useId, type KeyboardEvent } from "react";
import { cn } from "cn";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { describedBy, FieldFrame } from "./field-frame";
import { type FieldOption, fromRadix, toRadix } from "./field-value";
import { type FieldChange, useFieldValue } from "./use-field-value";

export type SelectFieldProps = {
  label: string;
  /** Sem `name`, o valor não vai no envio (campos que salvam por conta própria). */
  name?: string;
  options: FieldOption[];
  errors?: string[];
  hint?: string;
  id?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (event: FieldChange) => void;
  disabled?: boolean;
  required?: boolean;
  "aria-describedby"?: string;
  className?: string;
  labelClassName?: string;
  /** Classes da raiz do campo (rótulo e seletor), ex.: lado a lado. */
  frameClassName?: string;
  /** Teclas no seletor fechado; `preventDefault` impede o que o Radix faria com elas. */
  onTriggerKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
};

/**
 * Seletor do design system (Radix Select): lista nos tokens e nos dois temas, teclado completo.
 * O valor vai no envio por um campo oculto, o que permite opção vazia ("Todas", "Sem responsável").
 */
export function SelectField({
  label,
  name,
  options,
  errors,
  hint,
  id,
  value,
  defaultValue,
  onChange,
  disabled,
  required,
  "aria-describedby": describedByProp,
  className,
  labelClassName,
  frameClassName,
  onTriggerKeyDown,
}: SelectFieldProps) {
  const autoId = useId();
  const fieldId = id ?? (name ? `campo-${name}` : autoId);
  const { current, setCurrent, inputRef, resetDefault } = useFieldValue({
    value,
    defaultValue,
    options,
    onChange,
  });
  return (
    <FieldFrame
      id={fieldId}
      label={label}
      labelClassName={labelClassName}
      frameClassName={frameClassName}
      hint={hint}
      errors={errors}
    >
      <Select
        value={toRadix(current)}
        onValueChange={(next) => setCurrent(fromRadix(next))}
        disabled={disabled}
      >
        <SelectTrigger
          id={fieldId}
          aria-invalid={errors?.length ? true : undefined}
          aria-describedby={describedBy(fieldId, hint, errors, describedByProp)}
          aria-required={required || undefined}
          onKeyDown={onTriggerKeyDown}
          className={cn("w-full min-w-0", className)}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={toRadix(option.value)}
              disabled={option.disabled}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <input
        ref={inputRef}
        type="hidden"
        name={name}
        value={current}
        data-default={resetDefault}
        disabled={disabled}
      />
    </FieldFrame>
  );
}

import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FieldProps = ComponentProps<typeof Input> & {
  label: string;
  name: string;
  errors?: string[];
  hint?: string;
  /** Classes do rótulo (ex.: `sr-only` quando o contexto já mostra o que o campo é). */
  labelClassName?: string;
};

export function Field({
  label,
  name,
  errors,
  hint,
  labelClassName,
  id,
  "aria-describedby": describedByProp,
  ...inputProps
}: FieldProps) {
  const fieldId = id ?? `campo-${name}`;
  const hintId = `${fieldId}-dica`;
  const errorId = `${fieldId}-erro`;
  const hasError = Boolean(errors?.length);
  const describedBy =
    [describedByProp, hint ? hintId : null, hasError ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={fieldId} className={labelClassName}>
        {label}
      </Label>
      <Input
        id={fieldId}
        name={name}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        {...inputProps}
      />
      {hint ? (
        <p id={hintId} className="text-muted-foreground text-sm">
          {hint}
        </p>
      ) : null}
      {hasError ? (
        <p id={errorId} className="text-destructive text-sm">
          {errors?.join(" ")}
        </p>
      ) : null}
    </div>
  );
}

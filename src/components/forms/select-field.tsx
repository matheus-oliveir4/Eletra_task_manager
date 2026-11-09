import type { ComponentProps } from "react";
import { cn } from "cn";
import { controlClassName } from "@/components/forms/control-styles";
import { Label } from "@/components/ui/label";

type SelectFieldProps = ComponentProps<"select"> & {
  label: string;
  name: string;
  options: { value: string; label: string }[];
  errors?: string[];
  hint?: string;
};

/** Select nativo: acessível, funciona sem JS e em formulários. Mesmas classes do Input. */
export function SelectField({
  label,
  name,
  options,
  errors,
  hint,
  id,
  className,
  "aria-describedby": describedByProp,
  ...props
}: SelectFieldProps) {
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
      <Label htmlFor={fieldId}>{label}</Label>
      <select
        id={fieldId}
        name={name}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        className={cn(controlClassName, className)}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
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

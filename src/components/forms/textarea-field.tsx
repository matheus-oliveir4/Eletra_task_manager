import type { ComponentProps } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type TextareaFieldProps = ComponentProps<typeof Textarea> & {
  label: string;
  name: string;
  errors?: string[];
  hint?: string;
};

/** Campo de texto longo com rótulo, dica e erro ligados por aria-describedby (como Field). */
export function TextareaField({
  label,
  name,
  errors,
  hint,
  id,
  "aria-describedby": describedByProp,
  ...props
}: TextareaFieldProps) {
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
      <Textarea
        id={fieldId}
        name={name}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        {...props}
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

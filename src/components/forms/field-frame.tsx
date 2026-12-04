import { cn } from "cn";
import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

/** `aria-describedby` do campo: o externo, a dica e o erro, nessa ordem. */
export function describedBy(
  id: string,
  hint: string | undefined,
  errors: string[] | undefined,
  extra: string | undefined,
) {
  return (
    [extra, hint ? `${id}-dica` : null, errors?.length ? `${id}-erro` : null]
      .filter(Boolean)
      .join(" ") || undefined
  );
}

/** Rótulo, dica e erro comuns aos campos de seleção (mesmo markup do Input e do antigo SelectField). */
export function FieldFrame({
  id,
  label,
  labelClassName,
  frameClassName,
  hint,
  errors,
  children,
}: {
  id: string;
  label: string;
  labelClassName?: string;
  /** Classes da raiz (padrão: coluna em grade). */
  frameClassName?: string;
  hint?: string;
  errors?: string[];
  children: ReactNode;
}) {
  return (
    <div className={cn("grid gap-1.5", frameClassName)}>
      <Label htmlFor={id} className={labelClassName}>
        {label}
      </Label>
      {children}
      {hint ? (
        <p id={`${id}-dica`} className="text-muted-foreground text-sm">
          {hint}
        </p>
      ) : null}
      {errors?.length ? (
        <p id={`${id}-erro`} className="text-destructive text-sm">
          {errors.join(" ")}
        </p>
      ) : null}
    </div>
  );
}

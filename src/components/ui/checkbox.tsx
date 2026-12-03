"use client";

import * as React from "react";
import { cn } from "cn";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { CheckIcon, MinusIcon } from "lucide-react";
import { useFormReset } from "@/components/forms/use-form-reset";

type CheckedState = boolean | "indeterminate";

/**
 * Checkbox do shadcn, seguro para formulários: na limpeza do formulário (o React 19 limpa depois de cada
 * action), volta ao `defaultChecked` atual, como o nativo, e não avisa mudança. O Radix sozinho volta ao
 * valor de quando montou e chama `onCheckedChange`, o que reenviava formulários que salvam ao marcar.
 */
function Checkbox({
  className,
  checked,
  defaultChecked,
  onCheckedChange,
  ...props
}: Omit<React.ComponentProps<typeof CheckboxPrimitive.Root>, "ref">) {
  const controlled = checked !== undefined;
  const [inner, setInner] = React.useState<CheckedState>(
    defaultChecked ?? false,
  );
  const [seenDefault, setSeenDefault] = React.useState(defaultChecked);
  if (defaultChecked !== seenDefault) {
    setSeenDefault(defaultChecked);
    setInner(defaultChecked ?? false);
  }
  const ref = React.useRef<HTMLButtonElement>(null);
  const state = controlled ? checked : inner;
  const resetting = useFormReset(ref, () =>
    setInner(ref.current?.dataset.default === "true"),
  );
  return (
    <CheckboxPrimitive.Root
      ref={ref}
      data-default={String(defaultChecked === true)}
      checked={controlled ? checked : inner}
      // O input oculto do Radix (o que vai no envio) volta a este valor na limpeza: precisa ser o atual.
      defaultChecked={controlled ? undefined : defaultChecked}
      onCheckedChange={(next) => {
        if (resetting.current) return;
        if (!controlled) setInner(next);
        onCheckedChange?.(next);
      }}
      data-slot="checkbox"
      className={cn(
        "peer border-input data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground dark:data-[state=indeterminate]:bg-primary group-has-[:focus-visible]/field-label:not-data-checked:border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground group-has-[:focus-visible]/field-label:data-checked:border-primary dark:data-checked:bg-primary relative flex size-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors outline-none group-has-disabled/field:opacity-50 group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
      >
        {/* Misto (ex.: "selecionar todas" com só algumas marcadas): traço, para não parecer marcado. */}
        {state === "indeterminate" ? (
          <MinusIcon data-icon="mixed" />
        ) : (
          <CheckIcon data-icon="checked" />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };

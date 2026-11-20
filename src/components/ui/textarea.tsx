import * as React from "react";
import { cn } from "cn";
import { controlClassName } from "@/components/ui/control-styles";

/** Mesmas classes do Input, com altura livre (min-h) em vez da altura fixa. */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        controlClassName,
        "placeholder:text-muted-foreground field-sizing-content h-auto min-h-20 resize-y py-2",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };

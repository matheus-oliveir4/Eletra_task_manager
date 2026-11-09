"use client";

import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

/** `pending` explícito serve a formulários sem Server Action; senão usa o estado do <form action>. */
export function SubmitButton({
  children,
  pendingLabel = "Salvando…",
  pending: pendingProp,
  ...props
}: ComponentProps<typeof Button> & {
  pendingLabel?: string;
  pending?: boolean;
}) {
  const status = useFormStatus();
  const pending = pendingProp ?? status.pending;
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled}>
      {pending ? (
        <>
          <LoaderCircle
            className="size-4 motion-safe:animate-spin"
            aria-hidden
          />{" "}
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

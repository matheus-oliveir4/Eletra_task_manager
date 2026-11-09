import { CircleAlert, CircleCheck } from "lucide-react";
import type { FormState } from "@/lib/form-state";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function FormMessage({ state }: { state: FormState<unknown> }) {
  if (state.status === "error") {
    return (
      <Alert
        variant="destructive"
        role="alert"
        tabIndex={-1}
        data-form-message
        className="focus-visible:ring-destructive/30 outline-none focus-visible:ring-3"
      >
        <CircleAlert aria-hidden />
        <AlertDescription>{state.message}</AlertDescription>
      </Alert>
    );
  }
  if (state.status === "success") {
    return (
      <Alert role="status">
        <CircleCheck aria-hidden className="text-success" />
        <AlertDescription>{state.message}</AlertDescription>
      </Alert>
    );
  }
  return null;
}

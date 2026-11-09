"use client";

import { useEffect, type RefObject } from "react";
import type { FormState } from "@/lib/form-state";

export function useFocusFirstError(
  formRef: RefObject<HTMLFormElement | null>,
  state: FormState<unknown>,
) {
  useEffect(() => {
    if (state.status !== "error") return;
    const invalid = formRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]',
    );
    invalid?.focus();
  }, [formRef, state]);
}

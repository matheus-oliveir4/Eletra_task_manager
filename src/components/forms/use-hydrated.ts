"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** `false` no HTML do servidor e na hidratação; `true` depois que o JavaScript assumiu a página. */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

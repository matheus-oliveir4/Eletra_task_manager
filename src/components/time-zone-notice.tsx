"use client";

import { Globe } from "lucide-react";
import { useSyncExternalStore } from "react";
import { timeZonesDiffer } from "@/lib/dates";

const subscribe = () => () => {};

export function TimeZoneNotice({ orgTimeZone }: { orgTimeZone: string }) {
  const browserTimeZone = useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => orgTimeZone,
  );
  if (!timeZonesDiffer(browserTimeZone, orgTimeZone)) return null;
  return (
    <p
      className="text-muted-foreground flex items-center gap-1.5 text-xs"
      role="note"
    >
      <Globe className="size-3.5 shrink-0" aria-hidden />
      Horários no fuso {orgTimeZone}; seu dispositivo está em {browserTimeZone}.
    </p>
  );
}

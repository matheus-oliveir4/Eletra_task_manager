export function formatDateTime(value: Date | string, timeZone: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone,
  }).format(new Date(value));
}

export function formatDate(value: Date | string, timeZone: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone,
  }).format(new Date(value));
}

export function timeZoneOffsetMinutes(
  timeZone: string,
  at: Date = new Date(),
): number {
  const label =
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  if (label === "GMT") return 0;
  const match = /^GMT([+\-−])(\d{1,2})(?::(\d{2}))?$/.exec(label);
  if (!match) throw new Error(`Formato de fuso não reconhecido: ${label}`);
  const sign = match[1] === "+" ? 1 : -1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

export function timeZonesDiffer(
  a: string,
  b: string,
  at: Date = new Date(),
): boolean {
  return timeZoneOffsetMinutes(a, at) !== timeZoneOffsetMinutes(b, at);
}

/** Data sem horário (coluna date) "AAAA-MM-DD" para Date à meia-noite UTC, sem deslocar o dia. */
export function dateOnlyToDate(value: string): Date;
export function dateOnlyToDate(value: string | null): Date | null;
export function dateOnlyToDate(value: string | null): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

/** Date de uma coluna date (meia-noite UTC) para "AAAA-MM-DD". */
export function dateToDateOnly(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

/** "AAAA-MM-DD" em dd/mm/aaaa; o dia não depende do fuso de quem lê. */
export function formatDateOnly(value: string): string {
  return formatDate(dateOnlyToDate(value), "UTC");
}

/** "AAAA-MM-DDTHH:mm" no fuso informado → `Date` (instante). Duas passadas cobrem a mudança de horário de verão. */
export function localDateTimeToUtc(local: string, timeZone: string): Date {
  const asUtc = Date.parse(`${local}:00Z`);
  let guess = new Date(asUtc);
  for (let pass = 0; pass < 2; pass += 1)
    guess = new Date(asUtc - timeZoneOffsetMinutes(timeZone, guess) * 60_000);
  return guess;
}

/** Instante → "AAAA-MM-DDTHH:mm" no fuso informado (inverso de `localDateTimeToUtc`), para preencher formulários. */
export function utcToLocalDateTime(value: Date, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(value)
      .map((part) => [part.type, part.value]),
  ) as Record<"year" | "month" | "day" | "hour" | "minute", string>;
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function formatDateTime(value: Date | string, timeZone: string): string {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone }).format(
    new Date(value),
  );
}

export function formatDate(value: Date | string, timeZone: string): string {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone }).format(new Date(value));
}

export function timeZoneOffsetMinutes(timeZone: string, at: Date = new Date()): number {
  const label =
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(label);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

export function timeZonesDiffer(a: string, b: string, at: Date = new Date()): boolean {
  return timeZoneOffsetMinutes(a, at) !== timeZoneOffsetMinutes(b, at);
}

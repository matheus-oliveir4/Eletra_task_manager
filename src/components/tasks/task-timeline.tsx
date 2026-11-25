import { formatDateTime } from "@/lib/dates";
import type { TimelineEntry } from "@/server/tasks/timeline";

/** Linha do tempo da tarefa (D16): autor, quando e o que mudou, da mais recente para a mais antiga. */
export function TaskTimeline({
  entries,
  timeZone,
}: {
  entries: TimelineEntry[];
  timeZone: string;
}) {
  if (entries.length === 0)
    return (
      <p className="text-muted-foreground text-sm">
        Nenhuma mudança registrada.
      </p>
    );
  return (
    <ol className="grid gap-0">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="relative grid gap-1 border-l py-3 pl-5 last:pb-0"
        >
          <span
            className="bg-background border-primary absolute top-4 -left-1.25 size-2.5 rounded-full border-2"
            aria-hidden
          />
          <p className="text-muted-foreground text-xs">
            <span className="text-foreground font-medium">
              {entry.actor ?? "Sistema"}
            </span>{" "}
            ·{" "}
            <time dateTime={entry.at.toISOString()} className="tabular-nums">
              {formatDateTime(entry.at, timeZone)}
            </time>
          </p>
          <ul className="grid gap-0.5 text-sm">
            {entry.summary.map((line, index) => (
              <li key={index} className="break-words">
                {line}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

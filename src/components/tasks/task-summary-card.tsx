import { ArrowRight, ListTodo } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { STATUS_CATEGORY_LABELS, type StatusCategory } from "@/lib/tasks";
import type { ProjectTaskSummary } from "@/server/tasks/queries";

const ORDER: StatusCategory[] = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "DONE",
  "CANCELED",
];

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "danger";
}) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd
        className={
          tone === "danger" && value > 0
            ? "text-destructive text-2xl font-semibold tabular-nums"
            : "text-2xl font-semibold tabular-nums"
        }
      >
        {value}
      </dd>
    </div>
  );
}

/** Cartão Tarefas da visão geral (AC-06): contagens das tarefas ativas, com subtarefas. */
export function TaskSummaryCard({
  projectId,
  summary,
}: {
  projectId: string;
  summary: ProjectTaskSummary;
}) {
  return (
    <section
      aria-labelledby="projeto-tarefas"
      className="bg-card grid gap-4 rounded-lg border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="projeto-tarefas"
          className="font-display flex items-center gap-2 text-lg font-semibold"
        >
          <ListTodo className="text-primary size-5" aria-hidden />
          Tarefas
          <span className="text-muted-foreground text-sm font-normal">
            {summary.total === 1 ? "1 ativa" : `${summary.total} ativas`}
          </span>
        </h2>
        <Button asChild variant="outline" size="sm">
          <Link href={`/projetos/${projectId}/tarefas`}>
            Ver tarefas
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {ORDER.map((category) => (
          <Stat
            key={category}
            label={STATUS_CATEGORY_LABELS[category]}
            value={summary.byCategory[category]}
          />
        ))}
        <Stat label="Atrasadas" value={summary.overdue} tone="danger" />
        <Stat label="Bloqueadas" value={summary.blocked} />
      </dl>
    </section>
  );
}

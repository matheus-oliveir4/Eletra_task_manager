import { TaskDetail } from "@/components/tasks/task-detail";
import { TaskSheet } from "@/components/tasks/task-sheet";
import { parseTaskTab } from "@/lib/task-tabs";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getTaskDetail } from "@/server/tasks/queries";
import { getTaskTimeline } from "@/server/tasks/timeline";
import { numberOrNotFound } from "../../task-number";

// D19: dinâmica, sem cache, como a página inteira da tarefa.
export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ id: string; numero: string }>;
  searchParams?: Promise<{ aba?: string | string[] }>;
};

/** Mesma consulta e mesmo `TaskDetail` da página inteira; só a moldura (painel) muda. */
export default async function TaskPanel({ params, searchParams }: Params) {
  const actor = await requireUser();
  const { id, numero } = await params;
  const projectId = routeIdOrNotFound(id);
  const number = numberOrNotFound(numero);
  const tab = parseTaskTab((await searchParams)?.aba);
  const task = await orNotFound(getTaskDetail(actor, projectId, number));
  const timeline = await orNotFound(getTaskTimeline(actor, task.id));

  return (
    <TaskSheet projectId={projectId} number={task.number} title={task.title}>
      <TaskDetail
        task={task}
        timeline={timeline}
        projectId={projectId}
        timeZone={actor.organization.timezone}
        tab={tab}
        inPanel
      />
    </TaskSheet>
  );
}

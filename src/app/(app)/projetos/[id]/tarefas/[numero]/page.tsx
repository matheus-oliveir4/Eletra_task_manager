import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageContainer } from "@/components/app-shell/page-container";
import { TaskDetail } from "@/components/tasks/task-detail";
import { parseTaskTab } from "@/lib/task-tabs";
import { parseTaskNumber } from "@/lib/tasks";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getTaskDetail } from "@/server/tasks/queries";
import { getTaskTimeline } from "@/server/tasks/timeline";
import { taskTitle } from "../task-title";

// D19: dinâmica, sem cache; quem recarrega vê as mudanças de outros integrantes (AC-06).
export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ id: string; numero: string }>;
  searchParams?: Promise<{ aba?: string | string[] }>;
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id, numero } = await params;
  return taskTitle(id, numero);
}

/** Só dígitos na URL (o link usa o número puro); qualquer outra coisa é 404 sem consultar o banco. */
function numberOrNotFound(segment: string): number {
  const number = /^\d+$/.test(segment) ? parseTaskNumber(segment) : null;
  if (number === null) notFound();
  return number;
}

export default async function TaskPage({ params, searchParams }: Params) {
  const actor = await requireUser();
  const { id, numero } = await params;
  const projectId = routeIdOrNotFound(id);
  const number = numberOrNotFound(numero);
  const tab = parseTaskTab((await searchParams)?.aba);
  const task = await orNotFound(getTaskDetail(actor, projectId, number));
  // A tarefa pode sumir entre as duas leituras: também vira 404.
  const timeline = await orNotFound(getTaskTimeline(actor, task.id));

  return (
    <PageContainer variant="trabalho">
      <TaskDetail
        task={task}
        timeline={timeline}
        projectId={projectId}
        timeZone={actor.organization.timezone}
        tab={tab}
      />
    </PageContainer>
  );
}

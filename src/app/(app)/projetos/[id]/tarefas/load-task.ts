import { notFound } from "next/navigation";
import { parseTaskTab } from "@/lib/task-tabs";
import { parseTaskNumber } from "@/lib/tasks";
import { requireUser } from "@/server/auth/session";
import { orNotFound, routeIdOrNotFound } from "@/server/not-found";
import { getTaskDetail } from "@/server/tasks/queries";
import { getTaskTimeline } from "@/server/tasks/timeline";

/** Só dígitos na URL (o link usa o número puro); qualquer outra coisa é 404 sem consultar o banco. */
function numberOrNotFound(segment: string): number {
  const number = /^\d+$/.test(segment) ? parseTaskNumber(segment) : null;
  if (number === null) notFound();
  return number;
}

/**
 * Autenticação, validação da rota e consultas da tarefa, num lugar só: a página inteira e o painel lateral
 * (rota interceptada) mostram os mesmos dados com a mesma permissão.
 */
export async function loadTask(
  params: Promise<{ id: string; numero: string }>,
  searchParams?: Promise<{ aba?: string | string[] }>,
) {
  const actor = await requireUser();
  const { id, numero } = await params;
  const projectId = routeIdOrNotFound(id);
  const number = numberOrNotFound(numero);
  const tab = parseTaskTab((await searchParams)?.aba);
  const task = await orNotFound(getTaskDetail(actor, projectId, number));
  // A tarefa pode sumir entre as duas leituras: também vira 404.
  const timeline = await orNotFound(getTaskTimeline(actor, task.id));
  return {
    projectId,
    task,
    timeline,
    tab,
    timeZone: actor.organization.timezone,
  };
}

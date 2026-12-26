import { TaskDetail } from "@/components/tasks/task-detail";
import { TaskSheet } from "@/components/tasks/task-sheet";
import { loadTask } from "./load-task";

export type TaskPanelParams = {
  params: Promise<{ id: string; numero: string }>;
  searchParams?: Promise<{ aba?: string | string[] }>;
};

/**
 * Mesma carga e mesmo `TaskDetail` da página inteira; só a moldura (painel) muda. Usado pelas rotas
 * interceptadas da lista de tarefas e da página da sprint.
 */
export async function TaskPanel({ params, searchParams }: TaskPanelParams) {
  const { projectId, task, timeline, tab, timeZone } = await loadTask(
    params,
    searchParams,
  );

  return (
    <TaskSheet projectId={projectId} number={task.number} title={task.title}>
      <TaskDetail
        task={task}
        timeline={timeline}
        projectId={projectId}
        timeZone={timeZone}
        tab={tab}
        inPanel
      />
    </TaskSheet>
  );
}

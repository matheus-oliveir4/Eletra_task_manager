import { TaskDetail } from "@/components/tasks/task-detail";
import { TaskSheet } from "@/components/tasks/task-sheet";
import { loadTask } from "../../load-task";

// D19: dinâmica, sem cache, como a página inteira da tarefa.
export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ id: string; numero: string }>;
  searchParams?: Promise<{ aba?: string | string[] }>;
};

/** Mesma carga e mesmo `TaskDetail` da página inteira; só a moldura (painel) muda. */
export default async function TaskPanel({ params, searchParams }: Params) {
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

import {
  TaskPanel,
  type TaskPanelParams,
} from "../../../../../tarefas/task-panel";

// D19: dinâmica, sem cache, como a página inteira da tarefa.
export const dynamic = "force-dynamic";

export default function SprintTaskPanelRoute(props: TaskPanelParams) {
  return <TaskPanel {...props} />;
}

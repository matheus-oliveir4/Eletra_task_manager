import { TaskPanel, type TaskPanelParams } from "../../task-panel";

// D19: dinâmica, sem cache, como a página inteira da tarefa.
export const dynamic = "force-dynamic";

export default function TaskPanelRoute(props: TaskPanelParams) {
  return <TaskPanel {...props} />;
}

import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-container";
import { TaskDetail } from "@/components/tasks/task-detail";
import { loadTask } from "../load-task";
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

export default async function TaskPage({ params, searchParams }: Params) {
  const { projectId, task, timeline, tab, timeZone } = await loadTask(
    params,
    searchParams,
  );

  return (
    <PageContainer variant="trabalho">
      <TaskDetail
        task={task}
        timeline={timeline}
        projectId={projectId}
        timeZone={timeZone}
        tab={tab}
      />
    </PageContainer>
  );
}

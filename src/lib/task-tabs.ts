/** Abas da tarefa (L6). O valor vai no endereço, em `?aba=`; o padrão é `detalhes`. */
export const TASK_TABS = [
  { value: "detalhes", label: "Detalhes" },
  { value: "subtarefas", label: "Subtarefas" },
  { value: "checklist", label: "Checklist" },
  { value: "atividade", label: "Atividade" },
] as const;

export type TaskTab = (typeof TASK_TABS)[number]["value"];

export const DEFAULT_TASK_TAB: TaskTab = "detalhes";

/** Valor desconhecido, repetido ou ausente cai em Detalhes (nunca erro). */
export function parseTaskTab(raw: string | string[] | undefined): TaskTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (
    TASK_TABS.find((tab) => tab.value === value)?.value ?? DEFAULT_TASK_TAB
  );
}

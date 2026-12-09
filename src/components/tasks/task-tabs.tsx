"use client";

import { useState, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DEFAULT_TASK_TAB,
  TASK_TABS,
  parseTaskTab,
  type TaskTab,
} from "@/lib/task-tabs";

/**
 * Abas da tarefa. O conteúdo de cada aba vem pronto do servidor (`panels`); aqui só se troca a aba e se
 * grava `?aba=` com `history.replaceState` (suportado pelo Next, que sincroniza `useSearchParams`): não
 * empilha histórico e não pede a página de novo ao servidor.
 */
export function TaskTabs({
  value,
  panels,
  counts = {},
}: {
  value: TaskTab;
  panels: Record<TaskTab, ReactNode>;
  counts?: Partial<Record<TaskTab, number>>;
}) {
  const [current, setCurrent] = useState(value);
  const [seen, setSeen] = useState(value);
  // Se o endereço mudar por fora (voltar, link), a aba acompanha.
  if (value !== seen) {
    setSeen(value);
    setCurrent(value);
  }

  function change(next: string) {
    const tab = parseTaskTab(next);
    setCurrent(tab);
    const params = new URLSearchParams(window.location.search);
    if (tab === DEFAULT_TASK_TAB) params.delete("aba");
    else params.set("aba", tab);
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      query ? `${window.location.pathname}?${query}` : window.location.pathname,
    );
  }

  return (
    <Tabs value={current} onValueChange={change} className="gap-4">
      <TabsList variant="line" className="w-full justify-start">
        {TASK_TABS.map((tab) => {
          const count = counts[tab.value];
          return (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
              {count ? (
                <span className="text-muted-foreground tabular-nums">
                  {count}
                </span>
              ) : null}
            </TabsTrigger>
          );
        })}
      </TabsList>
      {TASK_TABS.map((tab) => (
        <TabsContent
          key={tab.value}
          value={tab.value}
          className="grid min-w-0 content-start gap-8"
        >
          {panels[tab.value]}
        </TabsContent>
      ))}
    </Tabs>
  );
}

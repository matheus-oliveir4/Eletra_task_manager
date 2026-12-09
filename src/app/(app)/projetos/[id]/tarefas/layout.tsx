import type { ReactNode } from "react";
import { TaskOrderProvider } from "@/components/tasks/task-order";

/**
 * Lista e tarefa (L5): `children` é a página (lista, tarefa inteira, nova); `painel` é o slot da rota
 * interceptada que abre a tarefa em painel lateral por cima da lista.
 */
export default function TasksLayout({
  children,
  painel,
}: {
  children: ReactNode;
  painel: ReactNode;
}) {
  return (
    <TaskOrderProvider>
      {children}
      {painel}
    </TaskOrderProvider>
  );
}

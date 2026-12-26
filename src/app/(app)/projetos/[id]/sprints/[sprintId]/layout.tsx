import type { ReactNode } from "react";
import { TaskOrderProvider } from "@/components/tasks/task-order";

/**
 * Página da sprint (L5): `children` é a página; `painel` é o slot da rota interceptada que abre a tarefa em
 * painel lateral por cima da lista da sprint, com anterior e próxima na ordem dela.
 */
export default function SprintLayout({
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

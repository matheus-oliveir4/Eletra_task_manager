"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type OrderState = {
  numbers: readonly number[];
  setNumbers: (numbers: readonly number[]) => void;
};

const TaskOrderContext = createContext<OrderState>({
  numbers: [],
  setNumbers: () => {},
});

/** Ordem visível (números) das tarefas da lista, para o anterior/próxima do painel (L5). */
export const useTaskOrder = () => useContext(TaskOrderContext).numbers;

/**
 * Fica no layout das tarefas, acima da lista e do painel: a lista registra a ordem e o painel (rota
 * interceptada, no outro slot) a lê.
 */
export function TaskOrderProvider({ children }: { children: ReactNode }) {
  const [numbers, setNumbers] = useState<readonly number[]>([]);
  const value = useMemo(() => ({ numbers, setNumbers }), [numbers]);
  return (
    <TaskOrderContext.Provider value={value}>
      {children}
    </TaskOrderContext.Provider>
  );
}

/** Renderizado pela lista: registra a ordem das tarefas principais, na ordem em que aparecem. */
export function TaskOrderRegistrar({ numbers }: { numbers: number[] }) {
  const { setNumbers } = useContext(TaskOrderContext);
  const key = numbers.join(",");
  useEffect(() => {
    setNumbers(key ? key.split(",").map(Number) : []);
    return () => setNumbers([]);
  }, [key, setNumbers]);
  return null;
}

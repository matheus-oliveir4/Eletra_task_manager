"use client";

import {
  createContext,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";

import type { LabelChip } from "@/server/tasks/queries";

type Option = { id: string; name: string };

type ListEditing = {
  statuses: Option[];
  members: Option[];
  /** Etiquetas ativas do projeto, para a escolha na linha. */
  labels: LabelChip[];
  /** Célula que gravou e deve receber o foco de volta se for montada de novo (a linha mudou de grupo). */
  focusRef: RefObject<string | null>;
};

const Context = createContext<ListEditing>({
  statuses: [],
  members: [],
  labels: [],
  focusRef: { current: null },
});

/** Opções da edição na célula, uma vez por lista. */
export function ListEditingProvider({
  statuses,
  members,
  labels,
  children,
}: {
  statuses: Option[];
  members: Option[];
  labels: LabelChip[];
  children: ReactNode;
}) {
  const focusRef = useRef<string | null>(null);
  const value = useMemo(
    () => ({ statuses, members, labels, focusRef }),
    [statuses, members, labels],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useListEditing = () => useContext(Context);

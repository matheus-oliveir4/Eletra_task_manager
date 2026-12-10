"use client";

import {
  createContext,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";

type Option = { id: string; name: string };

type ListEditing = {
  statuses: Option[];
  members: Option[];
  /** Célula que gravou e deve receber o foco de volta se for montada de novo (a linha mudou de grupo). */
  focusRef: RefObject<string | null>;
};

const Context = createContext<ListEditing>({
  statuses: [],
  members: [],
  focusRef: { current: null },
});

/** Opções da edição na célula, uma vez por lista. */
export function ListEditingProvider({
  statuses,
  members,
  children,
}: {
  statuses: Option[];
  members: Option[];
  children: ReactNode;
}) {
  const focusRef = useRef<string | null>(null);
  const value = useMemo(
    () => ({ statuses, members, focusRef }),
    [statuses, members],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useListEditing = () => useContext(Context);

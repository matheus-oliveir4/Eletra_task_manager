"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { cn } from "cn";
import { DENSITY_COOKIE, prefCookie, type Density } from "@/lib/ui-prefs";

type DensityState = { density: Density; setDensity: (next: Density) => void };

const DensityContext = createContext<DensityState>({
  density: "confortavel",
  setDensity: () => {},
});

export const useDensity = () => useContext(DensityContext);

/**
 * Densidade da lista (L4): o servidor passa o valor do cookie para o primeiro render sair certo; trocar grava o
 * cookie e atualiza `DensityScope` sem recarregar.
 */
export function DensityProvider({
  initial,
  children,
}: {
  initial: Density;
  children: React.ReactNode;
}) {
  const [density, setState] = useState(initial);
  const setDensity = useCallback((next: Density) => {
    setState(next);
    document.cookie = prefCookie(DENSITY_COOKIE, next);
  }, []);
  return (
    <DensityContext.Provider value={{ density, setDensity }}>
      {children}
    </DensityContext.Provider>
  );
}

/** Contêiner das linhas: o atributo `data-densidade` define a altura (`group-data-*` nas linhas). */
export function DensityScope({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const { density } = useDensity();
  return (
    <div data-densidade={density} className={cn("group/densidade", className)}>
      {children}
    </div>
  );
}

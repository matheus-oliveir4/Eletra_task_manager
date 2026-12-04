"use client";

import { Rows3 } from "lucide-react";
import { useDensity } from "@/components/tasks/density-scope";
import { Button } from "@/components/ui/button";

/** Botão de densidade da barra (L4): pressionado = compacta (32 px); solto = confortável (40 px). */
export function DensityToggle() {
  const { density, setDensity } = useDensity();
  const compact = density === "compacta";
  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={compact}
      onClick={() => setDensity(compact ? "confortavel" : "compacta")}
      // Só tem efeito na tabela (a partir de md). Pressionado: borda, texto e fundo primários, nos dois temas.
      className="aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-foreground dark:aria-pressed:border-primary dark:aria-pressed:bg-primary/20 hidden md:inline-flex"
    >
      <Rows3 className="size-4" aria-hidden />
      Compacta
    </Button>
  );
}

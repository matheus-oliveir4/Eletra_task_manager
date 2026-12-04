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
      className="aria-pressed:bg-muted"
    >
      <Rows3 className="size-4" aria-hidden />
      Compacta
    </Button>
  );
}

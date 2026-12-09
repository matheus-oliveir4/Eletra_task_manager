"use client";

import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export type PropertyRow = {
  id: string;
  label: string;
  value: ReactNode;
  /** Sem valor: fica atrás de "Mostrar N campos vazios". */
  empty?: boolean;
  /**
   * O valor já traz o próprio título (controles com `<h3>`): o rótulo visível não é lido de novo e o
   * título do controle vira só texto para leitor de tela.
   */
  control?: boolean;
};

/** Lista "rótulo à esquerda, valor à direita" (L6), com os campos vazios recolhidos. */
export function TaskProperties({ rows }: { rows: PropertyRow[] }) {
  const [showEmpty, setShowEmpty] = useState(false);
  const filled = rows.filter((row) => !row.empty);
  const empty = rows.filter((row) => row.empty);
  const visible = showEmpty ? rows : filled;

  return (
    <div className="grid gap-3">
      <div className="bg-card grid divide-y rounded-lg border">
        {visible.map((row) => (
          <div
            key={row.id}
            className="grid gap-1 px-4 py-2.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-start sm:gap-4"
          >
            <span
              aria-hidden={row.control ? true : undefined}
              className="text-muted-foreground pt-0.5 text-sm"
            >
              {row.label}
            </span>
            <div
              className={
                row.control
                  ? "min-w-0 font-medium break-words [&_h3]:sr-only"
                  : "min-w-0 font-medium break-words"
              }
            >
              {row.value}
            </div>
          </div>
        ))}
      </div>
      {empty.length > 0 ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-fit"
          aria-expanded={showEmpty}
          onClick={() => setShowEmpty((current) => !current)}
        >
          <ChevronDown
            aria-hidden
            className={
              showEmpty
                ? "rotate-180 transition-transform"
                : "transition-transform"
            }
          />
          {showEmpty
            ? "Ocultar campos vazios"
            : `Mostrar ${empty.length} ${empty.length === 1 ? "campo vazio" : "campos vazios"}`}
        </Button>
      ) : null}
    </div>
  );
}

"use client";

import { ListFilter } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

/**
 * Botão Filtro e o popover com o formulário de filtros (recebido como `children`, renderizado no
 * servidor). O Radix devolve o foco ao botão ao fechar.
 */
export function FilterPopover({
  activeCount,
  children,
}: {
  activeCount: number;
  children: ReactNode;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline">
          <ListFilter aria-hidden />
          Filtro
          {activeCount > 0 ? (
            <>
              {" "}
              <span className="bg-primary text-primary-foreground inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.7rem] leading-none">
                {activeCount}
                <span className="sr-only">
                  {activeCount === 1 ? " ativo" : " ativos"}
                </span>
              </span>
            </>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Filtros"
        collisionPadding={16}
        className="max-h-(--radix-popover-content-available-height) w-[min(42rem,calc(100vw-2rem))] overflow-y-auto p-4"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

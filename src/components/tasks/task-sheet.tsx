"use client";

import { ChevronDown, ChevronUp, Maximize2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { useTaskOrder } from "@/components/tasks/task-order";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { formatTaskNumber } from "@/lib/tasks";
import { taskNeighbors } from "@/lib/task-neighbors";

/** Link da tarefa na lista (ou cartão) que está visível; o outro modo fica com `display: none`. */
function originLink(number: number): HTMLElement | null {
  const links = document.querySelectorAll<HTMLElement>(
    `[data-tarefa="${number}"]`,
  );
  return Array.from(links).find((link) => link.getClientRects().length) ?? null;
}

/** Onde as setas já têm função própria (digitar, abas, seletores, menus): o atalho de navegação não interfere. */
const OWN_ARROWS =
  'input, textarea, select, [contenteditable="true"], [role="tablist"], [role="tab"], [role="combobox"], [role="listbox"], [role="option"], [role="menu"], [role="menuitem"], [role="radiogroup"], [role="slider"], [role="spinbutton"]';

/**
 * Tarefa em painel lateral (L5). Vive no slot `@painel`, renderizado só quando a navegação suave
 * intercepta a rota da tarefa: por isso o painel existe enquanto estiver montado e "fechar" é voltar no
 * histórico (a lista continua montada atrás, com filtros e rolagem). Recarregar a URL abre a página inteira.
 * Anterior e próxima (botões ou setas ↑ ↓ com o foco no painel) trocam a entrada do histórico (`replace`),
 * então um voltar só leva à lista.
 */
export function TaskSheet({
  projectId,
  number,
  title,
  children,
}: {
  projectId: string;
  number: number;
  title: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const neighbors = taskNeighbors(useTaskOrder(), number);

  const taskHref = (target: number) =>
    `/projetos/${projectId}/tarefas/${target}`;
  const aba = searchParams.get("aba");
  const fullPageHref = `${taskHref(number)}${aba ? `?aba=${encodeURIComponent(aba)}` : ""}`;

  // Numa navegação suave para a lista ou o quadro (ex.: "Ver em quadro" no Ctrl+K) o Next conserva o slot
  // montado: o painel só fica aberto enquanto o endereço é o da tarefa.
  const open = pathname === taskHref(number);

  return (
    <Sheet open={open} onOpenChange={(next) => !next && router.back()}>
      <SheetContent
        aria-describedby={undefined}
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-none data-[side=right]:md:max-w-xl"
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
            return;
          const target = event.target as HTMLElement;
          // Eventos de portais aninhados (diálogo, popover) borbulham no React: só vale o que está no painel.
          if (!event.currentTarget.contains(target)) return;
          if (event.defaultPrevented || target.closest(OWN_ARROWS)) return;
          const to =
            event.key === "ArrowDown" ? neighbors?.next : neighbors?.previous;
          if (to == null) return;
          event.preventDefault();
          router.replace(taskHref(to), { scroll: false });
        }}
        onOpenAutoFocus={(event) => {
          // O padrão do Radix foca o primeiro campo do conteúdo (ex.: a observação do bloqueio).
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        onEscapeKeyDown={(event) => {
          // Num campo com mudança ainda não gravada, o Esc cancela a mudança e o painel fica.
          if ((event.target as HTMLElement).closest("[data-edicao]"))
            event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          // Sem gatilho no Sheet, o foco iria ao corpo da página: devolve à linha de origem.
          const origin = originLink(number);
          if (origin) {
            event.preventDefault();
            origin.focus();
          }
        }}
      >
        <div className="flex items-center gap-1 border-b p-3 pe-12">
          {neighbors?.previous != null ? (
            <Button asChild variant="ghost" size="icon-sm">
              <Link
                href={taskHref(neighbors.previous)}
                replace
                scroll={false}
                aria-label="Tarefa anterior"
                title="Tarefa anterior"
              >
                <ChevronUp aria-hidden />
              </Link>
            </Button>
          ) : neighbors ? (
            <Button
              variant="ghost"
              size="icon-sm"
              disabled
              aria-label="Tarefa anterior"
            >
              <ChevronUp aria-hidden />
            </Button>
          ) : null}
          {neighbors?.next != null ? (
            <Button asChild variant="ghost" size="icon-sm">
              <Link
                href={taskHref(neighbors.next)}
                replace
                scroll={false}
                aria-label="Próxima tarefa"
                title="Próxima tarefa"
              >
                <ChevronDown aria-hidden />
              </Link>
            </Button>
          ) : neighbors ? (
            <Button
              variant="ghost"
              size="icon-sm"
              disabled
              aria-label="Próxima tarefa"
            >
              <ChevronDown aria-hidden />
            </Button>
          ) : null}
          {/* Link comum, de propósito: carrega a página inteira em vez de ser interceptado de novo. */}
          <Button asChild variant="ghost" size="icon-sm">
            <a
              href={fullPageHref}
              aria-label="Abrir em página inteira"
              title="Abrir em página inteira"
            >
              <Maximize2 aria-hidden />
            </a>
          </Button>
        </div>
        <SheetTitle className="sr-only">
          {formatTaskNumber(number)} · {title}
        </SheetTitle>
        <div key={number} className="min-h-0 flex-1 overflow-y-auto p-4 pt-1">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}

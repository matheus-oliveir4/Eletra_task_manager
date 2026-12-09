"use client";

import {
  Command as CommandIcon,
  List,
  Plus,
  SquareKanban,
  type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/tasks/status-badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  searchUrl,
  type SearchResult,
  type SearchTask,
} from "@/lib/search";
import { boardTabHref, listTabHref } from "@/lib/task-filter-chips";
import { formatTaskNumber } from "@/lib/tasks";
import { parseTaskListFilters } from "@/lib/validation/tasks";

const SEARCH_DELAY_MS = 200;
const LABEL = "Busca rápida (Ctrl+K)";
const PLACEHOLDER = "Buscar tarefa ou ação";

type ActionId = "new" | "list" | "board";
type Action = { id: ActionId; label: string; icon: LucideIcon };

const NEW_TASK: Action = { id: "new", label: "Nova tarefa", icon: Plus };
const VIEW_ACTIONS: Action[] = [
  { id: "list", label: "Ver em lista", icon: List },
  { id: "board", label: "Ver em quadro", icon: SquareKanban },
];

/** Resposta da última consulta; `term` vazio = só a permissão, pedida ao abrir. */
type Answer = { term: string; data: SearchResult | null };

/** O projeto do endereço (`/projetos/{id}/...`); `/projetos/novo` não é um projeto. */
function projectOf(pathname: string): string | null {
  const id = /^\/projetos\/([^/]+)/.exec(pathname)?.[1];
  return id && id !== "novo" ? id : null;
}

function isTextField(target: EventTarget | null) {
  return (
    target instanceof Element &&
    (target.matches(
      "textarea, select, input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset])",
    ) ||
      target.closest('[contenteditable]:not([contenteditable="false"])') !==
        null)
  );
}

/**
 * Navegação com recarga, por um link comum, quando a rota interceptada do painel (L5) atrapalharia a
 * navegação suave: ela captura `nova` e só atende tarefas do projeto atual.
 */
function openWithReload(href: string) {
  const link = document.createElement("a");
  link.href = href;
  document.body.append(link);
  link.click();
  link.remove();
}

/** Os endereços das abas Lista e Quadro; na lista, levam a busca e os filtros atuais (como a barra). */
function viewHref(projectId: string, pathname: string, view: "list" | "board") {
  const basePath = `/projetos/${projectId}/tarefas`;
  const params = new URLSearchParams(
    pathname === basePath ? window.location.search : "",
  );
  const filters = parseTaskListFilters(
    Object.fromEntries(
      [...new Set(params.keys())].map((key) => {
        const values = params.getAll(key);
        return [key, values.length > 1 ? values : values[0]];
      }),
    ),
  );
  if (view === "board") return boardTabHref(basePath, filters);
  return listTabHref(
    basePath,
    filters.view === "quadro" ? { ...filters, groupBy: "list" } : filters,
  );
}

/**
 * Paleta de busca rápida (L8): Ctrl+K/⌘K ou o botão da barra superior. A busca roda no servidor com a
 * permissão aplicada; dentro de um projeto, há também as ações dele.
 */
export function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const projectId = projectOf(pathname);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [canCreate, setCanCreate] = useState<boolean | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  const term = query.trim();
  const searching = term.length >= SEARCH_MIN_LENGTH;
  const asked = searching ? term : "";

  const show = useCallback(() => {
    previousFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setQuery("");
    setSelected("");
    setAnswer(null);
    setCanCreate(null);
    setOpen(true);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.key?.toLowerCase() !== "k" ||
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey
      )
        return;
      // Aberta, o foco está no campo dela: o navegador não pode levar o atalho para a barra de endereço.
      if (!open && isTextField(event.target)) return;
      event.preventDefault();
      if (!open) show();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, show]);

  useEffect(() => {
    if (!open || (!asked && !projectId)) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const response = await fetch(searchUrl(asked || null, projectId), {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error();
          const data = (await response.json()) as SearchResult;
          if (controller.signal.aborted) return;
          setAnswer({ term: asked, data });
          setCanCreate(data.canCreate);
          // A seleção vai para o primeiro item que chegou (as ações já estavam na tela).
          if (data.tasks[0]) setSelected(`tarefa-${data.tasks[0].id}`);
          else if (data.projects[0])
            setSelected(`projeto-${data.projects[0].id}`);
          else if (!asked && data.canCreate) setSelected("acao-new");
        } catch {
          if (controller.signal.aborted) return;
          setAnswer({ term: asked, data: null });
          setCanCreate(false);
        }
      },
      asked ? SEARCH_DELAY_MS : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, asked, projectId]);

  function openTask(task: SearchTask) {
    setOpen(false);
    const href = `/projetos/${task.project.id}/tarefas/${task.number}`;
    const onTasks = projectId && pathname.split("/")[3] === "tarefas";
    if (onTasks && task.project.id !== projectId) openWithReload(href);
    else router.push(href);
  }

  function openProject(id: string) {
    setOpen(false);
    router.push(`/projetos/${id}`);
  }

  function runAction(id: ActionId, currentProject: string) {
    setOpen(false);
    if (id === "new")
      openWithReload(`/projetos/${currentProject}/tarefas/nova`);
    else router.push(viewHref(currentProject, pathname, id));
  }

  // Só a resposta do termo atual aparece: a anterior não pode ser aberta com Enter.
  const current = searching && answer?.term === term ? answer : null;
  const tasks = current?.data?.tasks ?? [];
  const projects = current?.data?.projects ?? [];
  const failed = current !== null && current.data === null;

  // Espera a permissão para as ações não mudarem de lugar debaixo do cursor.
  const actions =
    !projectId || canCreate === null
      ? []
      : [...(canCreate ? [NEW_TASK] : []), ...VIEW_ACTIONS].filter((action) =>
          action.label.toLowerCase().includes(term.toLowerCase()),
        );

  const status = !searching
    ? `Digite ao menos ${SEARCH_MIN_LENGTH} caracteres.`
    : !current
      ? "Buscando…"
      : !failed && tasks.length + projects.length + actions.length === 0
        ? "Nada encontrado. Tente outro termo."
        : "";

  return (
    <>
      <Button
        type="button"
        variant="outline"
        aria-label={LABEL}
        aria-keyshortcuts="Control+K Meta+K"
        title={LABEL}
        onClick={show}
      >
        <CommandIcon aria-hidden /> K
      </Button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Busca rápida"
        description="Tarefas e projetos que você pode ver, e ações do projeto atual."
        className="top-[12vh] sm:max-w-140"
        onCloseAutoFocus={(event) => {
          // Aberta pelo teclado não há gatilho: o foco volta para onde estava.
          event.preventDefault();
          previousFocus.current?.focus();
        }}
      >
        <Command
          shouldFilter={false}
          label={PLACEHOLDER}
          value={selected}
          onValueChange={setSelected}
        >
          <CommandInput
            value={query}
            onValueChange={(value) => {
              setSelected("");
              setQuery(value);
            }}
            maxLength={SEARCH_MAX_LENGTH}
            placeholder={PLACEHOLDER}
          >
            <kbd className="text-muted-foreground bg-background hidden rounded border px-1.5 font-sans text-xs md:inline">
              Esc
            </kbd>
          </CommandInput>
          <CommandList className="max-h-[60vh]">
            {tasks.length > 0 ? (
              <CommandGroup heading="Tarefas">
                {tasks.map((task) => (
                  <CommandItem
                    key={task.id}
                    value={`tarefa-${task.id}`}
                    title={task.title}
                    // Sem o ícone de "marcado": o status encosta à direita, como no protótipo.
                    className="[&>svg]:hidden"
                    onSelect={() => openTask(task)}
                  >
                    <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                      {formatTaskNumber(task.number)}
                    </span>{" "}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{task.title}</span>{" "}
                      <span className="text-muted-foreground block truncate text-xs">
                        {task.project.name}
                      </span>
                    </span>{" "}
                    <StatusBadge
                      name={task.status.name}
                      color={task.status.color}
                      className="max-w-32 shrink-0"
                    />
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {projects.length > 0 ? (
              <CommandGroup heading="Projetos">
                {projects.map((project) => (
                  <CommandItem
                    key={project.id}
                    value={`projeto-${project.id}`}
                    onSelect={() => openProject(project.id)}
                  >
                    <span className="truncate">{project.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {projectId && actions.length > 0 ? (
              <CommandGroup heading="Ações">
                {actions.map((action) => (
                  <CommandItem
                    key={action.id}
                    value={`acao-${action.id}`}
                    onSelect={() => runAction(action.id, projectId)}
                  >
                    <action.icon aria-hidden />
                    {action.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
          </CommandList>
          {failed ? (
            <p role="alert" className="text-destructive px-3 py-2 text-sm">
              Não foi possível buscar. Tente novamente.
            </p>
          ) : null}
          {/* Região sempre presente: o leitor de tela anuncia a troca do texto. */}
          <p
            role="status"
            className="text-muted-foreground px-3 py-2 text-sm empty:p-0"
          >
            {status}
          </p>
        </Command>
      </CommandDialog>
    </>
  );
}

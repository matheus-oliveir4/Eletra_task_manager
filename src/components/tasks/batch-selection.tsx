"use client";

import { LoaderCircle, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useFormStatus } from "react-dom";
import { FormMessage } from "@/components/forms/form-message";
import { PersonField } from "@/components/forms/person-field";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useSafeAction } from "@/components/forms/use-safe-action";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDateTime } from "@/lib/dates";
import { PROJECT_PRIORITIES, PROJECT_PRIORITY_LABELS } from "@/lib/projects";
import type { BatchFailure, BatchResult } from "@/lib/task-batch";
import { formatTaskNumber } from "@/lib/tasks";
import { MAX_BATCH, type BatchAction } from "@/lib/validation/task-extras";
import { batchUpdateAction } from "@/server/tasks/actions";
import type { ProjectMember, TaskRow } from "@/server/tasks/queries";

type Picked = { taskId: string; version: number };

type Selection = {
  isSelected: (taskId: string) => boolean;
  /** Marca ou desmarca as tarefas, guardando a versão vista na tela (AC-20). */
  set: (rows: Pick<TaskRow, "id" | "version">[], checked: boolean) => void;
};

const SelectionContext = createContext<Selection | null>(null);

type Options = {
  statuses: { id: string; name: string }[];
  lists: { id: string; name: string }[];
  members: ProjectMember[];
  labels: { id: string; name: string }[];
};

const countText = (count: number) =>
  count === 1 ? "1 tarefa selecionada" : `${count} tarefas selecionadas`;

const taskCount = (count: number) =>
  count === 1 ? "1 tarefa" : `${count} tarefas`;

const OVER_LIMIT_ID = "lote-limite";

/** Destino do foco que pode ser lido pelo `tabIndex={-1}`, com anel visível. */
const FOCUS_TARGET =
  "focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-3";

/** Ignora o clique enquanto o controle está indisponível (`aria-disabled` mantém o foco nele). */
const blockWhen =
  (blocked: boolean) => (event: { preventDefault: () => void }) => {
    if (blocked) event.preventDefault();
  };

/** Caixa de seleção de uma tarefa (linha ou cartão); some sem o lote. */
export function SelectTaskCheckbox({
  row,
}: {
  row: Pick<TaskRow, "id" | "version" | "number" | "title">;
}) {
  const selection = useContext(SelectionContext);
  if (!selection) return null;
  return (
    <Checkbox
      checked={selection.isSelected(row.id)}
      onCheckedChange={(checked) => selection.set([row], checked === true)}
      aria-label={`Selecionar ${formatTaskNumber(row.number)} · ${row.title}`}
    />
  );
}

/** Marca ou desmarca as tarefas principais do grupo; "misto" quando só algumas estão marcadas. */
export function SelectGroupCheckbox({
  rows,
  label,
}: {
  rows: Pick<TaskRow, "id" | "version">[];
  label: string;
}) {
  const selection = useContext(SelectionContext);
  if (!selection) return null;
  const count = rows.filter((row) => selection.isSelected(row.id)).length;
  const all = count === rows.length;
  return (
    <Checkbox
      checked={all ? true : count > 0 ? "indeterminate" : false}
      onCheckedChange={() => selection.set(rows, !all)}
      aria-label={`Selecionar todas de ${label}`}
    />
  );
}

const ACTION_OPTIONS: { value: "" | BatchAction; label: string }[] = [
  { value: "", label: "Escolha uma ação" },
  { value: "status", label: "Mudar status" },
  { value: "assignee", label: "Mudar responsável" },
  { value: "priority", label: "Mudar prioridade" },
  { value: "list", label: "Mover para a lista" },
  { value: "addLabels", label: "Incluir etiqueta" },
  { value: "removeLabels", label: "Remover etiqueta" },
  { value: "archive", label: "Arquivar" },
];

const choose = (label: string) => ({ value: "", label });

function ValueField({
  action,
  options,
  errors,
}: {
  action: string;
  options: Options;
  errors?: Record<string, string[] | undefined>;
}) {
  const className = "sm:w-56";
  switch (action) {
    case "status":
      return (
        <SelectField
          id="lote-status"
          label="Status"
          name="statusId"
          className={className}
          options={[
            choose("Escolha o status"),
            ...options.statuses.map((s) => ({ value: s.id, label: s.name })),
          ]}
          errors={errors?.statusId}
        />
      );
    case "assignee":
      return (
        <PersonField
          id="lote-responsavel"
          label="Responsável"
          name="assigneeId"
          className={className}
          searchPlaceholder="Buscar por nome"
          options={[
            { value: "", label: "Sem responsável" },
            ...options.members.map((m) => ({ value: m.id, label: m.name })),
          ]}
          errors={errors?.assigneeId}
        />
      );
    case "priority":
      return (
        <SelectField
          id="lote-prioridade"
          label="Prioridade"
          name="priority"
          className={className}
          options={[
            choose("Escolha a prioridade"),
            ...PROJECT_PRIORITIES.map((p) => ({
              value: p,
              label: PROJECT_PRIORITY_LABELS[p],
            })),
          ]}
          errors={errors?.priority}
        />
      );
    case "list":
      return (
        <SelectField
          id="lote-lista"
          label="Lista"
          name="listId"
          className={className}
          hint="Subtarefas ficam na lista da principal."
          options={[
            choose("Escolha a lista"),
            ...options.lists.map((l) => ({ value: l.id, label: l.name })),
          ]}
          errors={errors?.listId}
        />
      );
    case "addLabels":
    case "removeLabels":
      return (
        <SelectField
          id="lote-etiqueta"
          label="Etiqueta"
          name="labelIds"
          className={className}
          options={[
            choose("Escolha a etiqueta"),
            ...options.labels.map((l) => ({ value: l.id, label: l.name })),
          ]}
          errors={errors?.labelIds}
        />
      );
    default:
      return null;
  }
}

/** D15 em lote: confirma antes, porque as subtarefas ativas vão junto. */
function ArchiveConfirm({
  count,
  over,
  formRef,
}: {
  count: number;
  over: boolean;
  formRef: RefObject<HTMLFormElement | null>;
}) {
  // O gatilho fica montado durante o envio: mostra o estado e não reabre a confirmação.
  const { pending } = useFormStatus();
  const blocked = pending || over;
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          className="justify-self-start aria-disabled:opacity-50"
          aria-disabled={blocked || undefined}
          aria-describedby={over ? OVER_LIMIT_ID : undefined}
          onClick={blockWhen(blocked)}
        >
          {pending ? (
            <>
              <LoaderCircle
                className="size-4 motion-safe:animate-spin"
                aria-hidden
              />{" "}
              Arquivando…
            </>
          ) : (
            <>Arquivar {taskCount(count)}</>
          )}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Arquivar {taskCount(count)}?</AlertDialogTitle>
          <AlertDialogDescription>
            As subtarefas ativas de cada uma também são arquivadas. As tarefas
            ficam somente leitura, com o histórico mantido, e podem ser
            restauradas pelo filtro Arquivadas.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => formRef.current?.requestSubmit()}>
            Arquivar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function failureText(failure: BatchFailure, timeZone: string): string {
  const task =
    failure.number === null
      ? "Tarefa indisponível"
      : formatTaskNumber(failure.number);
  const conflict = failure.conflict
    ? ` Alterada por ${failure.conflict.by ?? "outra pessoa"}${
        failure.conflict.at
          ? ` em ${formatDateTime(failure.conflict.at, timeZone)}`
          : ""
      }.`
    : "";
  return `${task}: ${failure.reason}${conflict}`;
}

type Summary = { message: string; result: BatchResult };

function BatchForm({
  projectId,
  picked,
  options,
  onDone,
}: {
  projectId: string;
  picked: Picked[];
  options: Options;
  onDone: (summary: Summary) => void;
}) {
  const [state, formAction] = useSafeAction(batchUpdateAction);
  const [action, setAction] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const failure = state.status === "error" ? state : null;
  const over = picked.length > MAX_BATCH;
  useFocusFirstError(formRef, failure);
  useEffect(() => {
    if (state.status !== "success") return;
    const result = (state as { data?: BatchResult }).data;
    if (result) onDone({ message: state.message, result });
  }, [state, onDone]);
  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="grid gap-3 sm:flex sm:flex-wrap sm:items-end"
    >
      {failure && !failure.fieldErrors ? (
        <div className="sm:basis-full">
          <FormMessage state={failure} />
        </div>
      ) : null}
      <input type="hidden" name="projectId" value={projectId} />
      <input
        type="hidden"
        name="items"
        value={picked.map((p) => `${p.taskId}:${p.version}`).join(",")}
      />
      <SelectField
        id="lote-acao"
        label="Ação"
        name="action"
        className="sm:w-56"
        options={ACTION_OPTIONS}
        value={action}
        onChange={(event) => setAction(event.target.value)}
        errors={failure?.fieldErrors?.action ?? failure?.fieldErrors?.items}
      />
      <ValueField
        key={action}
        action={action}
        options={options}
        errors={failure?.fieldErrors}
      />
      {action === "archive" ? (
        <ArchiveConfirm count={picked.length} over={over} formRef={formRef} />
      ) : (
        <SubmitButton
          pendingLabel="Aplicando…"
          className="justify-self-start aria-disabled:opacity-50"
          aria-disabled={over || undefined}
          aria-describedby={over ? OVER_LIMIT_ID : undefined}
          onClick={blockWhen(over)}
        >
          Aplicar
        </SubmitButton>
      )}
      {over ? (
        <p
          id={OVER_LIMIT_ID}
          className="text-destructive text-sm sm:basis-full"
        >
          Selecione no máximo {MAX_BATCH} tarefas por vez.
        </p>
      ) : null}
    </form>
  );
}

/**
 * D31: guarda a seleção da lista (com a versão vista de cada tarefa) e mostra a barra de ações em lote
 * enquanto houver seleção ou resumo. O resumo fica numa região viva e lista cada falha com o motivo.
 */
export function BatchSelection({
  projectId,
  enabled,
  options,
  timeZone,
  children,
}: {
  projectId: string;
  enabled: boolean;
  options: Options;
  timeZone: string;
  children: ReactNode;
}) {
  const [picked, setPicked] = useState<Picked[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const barHeadingRef = useRef<HTMLHeadingElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  // Estável: o efeito do formulário só roda de novo quando chega uma resposta nova.
  const done = useCallback((next: Summary) => {
    setSummary(next);
    setPicked([]);
  }, []);
  // A resposta desmonta o formulário (e o botão que tinha o foco): o foco vai para o resumo.
  useEffect(() => {
    if (summary) summaryRef.current?.focus();
  }, [summary]);
  if (!enabled) return <>{children}</>;

  /** O controle clicado vai sumir: leva o foco ao que fica na tela (resumo, barra ou lista). */
  const focusAfter = (target: "summary" | "bar") => {
    const heading =
      listRef.current?.querySelector<HTMLElement>("h2[tabindex='-1']");
    const element =
      (target === "summary" ? summaryRef.current : barHeadingRef.current) ??
      heading ??
      document.getElementById("conteudo");
    element?.focus();
  };

  const selection: Selection = {
    isSelected: (taskId) => picked.some((p) => p.taskId === taskId),
    set: (rows, checked) =>
      setPicked((current) => {
        const rest = current.filter(
          (p) => !rows.some((row) => row.id === p.taskId),
        );
        return checked
          ? [
              ...rest,
              ...rows.map((row) => ({ taskId: row.id, version: row.version })),
            ]
          : rest;
      }),
  };
  return (
    <SelectionContext.Provider value={selection}>
      <div ref={listRef} className="contents">
        {children}
      </div>
      {picked.length > 0 || summary ? (
        <section
          aria-label="Ações em lote"
          className="bg-card sticky bottom-4 z-20 grid gap-3 rounded-lg border p-4 shadow-lg"
        >
          {picked.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  ref={barHeadingRef}
                  tabIndex={-1}
                  className={`font-display text-base font-semibold ${FOCUS_TARGET}`}
                >
                  {countText(picked.length)}
                </h2>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    focusAfter("summary");
                    setPicked([]);
                  }}
                >
                  Limpar seleção
                </Button>
              </div>
              <BatchForm
                projectId={projectId}
                picked={picked}
                options={options}
                onDone={done}
              />
            </>
          ) : null}
          {/* Sempre montada, para anunciar o resumo quando ele chega; vazia, não ocupa espaço. */}
          <div role="status" className={summary ? "grid gap-2" : "sr-only"}>
            {summary ? (
              <>
                <p
                  ref={summaryRef}
                  tabIndex={-1}
                  className={`font-medium ${FOCUS_TARGET}`}
                >
                  {summary.message}
                </p>
                {summary.result.failed.length > 0 ? (
                  <ul
                    aria-label="Tarefas não alteradas"
                    className="text-muted-foreground grid list-disc gap-1 pl-5 text-sm"
                  >
                    {summary.result.failed.map((failure, index) => (
                      <li key={`${failure.number ?? "x"}-${index}`}>
                        {failureText(failure, timeZone)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
          </div>
          {summary ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="justify-self-start"
              onClick={() => {
                focusAfter("bar");
                setSummary(null);
              }}
            >
              <X className="size-4" aria-hidden />
              Fechar resumo
            </Button>
          ) : null}
        </section>
      ) : null}
    </SelectionContext.Provider>
  );
}

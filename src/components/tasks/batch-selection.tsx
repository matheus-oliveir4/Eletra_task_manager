"use client";

import { X } from "lucide-react";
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
import type { BatchAction } from "@/lib/validation/task-extras";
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
  formRef,
}: {
  count: number;
  formRef: RefObject<HTMLFormElement | null>;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" className="justify-self-start">
          Arquivar {taskCount(count)}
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
        <ArchiveConfirm count={picked.length} formRef={formRef} />
      ) : (
        <SubmitButton pendingLabel="Aplicando…" className="justify-self-start">
          Aplicar
        </SubmitButton>
      )}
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
  // Estável: o efeito do formulário só roda de novo quando chega uma resposta nova.
  const done = useCallback((next: Summary) => {
    setSummary(next);
    setPicked([]);
  }, []);
  if (!enabled) return <>{children}</>;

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
      {children}
      {picked.length > 0 || summary ? (
        <section
          aria-label="Ações em lote"
          className="bg-card sticky bottom-4 z-20 grid gap-3 rounded-lg border p-4 shadow-lg"
        >
          {picked.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold">
                  {countText(picked.length)}
                </h2>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPicked([])}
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
                <p className="font-medium">{summary.message}</p>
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
              onClick={() => setSummary(null)}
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

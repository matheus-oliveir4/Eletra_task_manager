"use client";

import { Tags } from "lucide-react";
import {
  startTransition,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { PersonCommand } from "@/components/forms/person-field";
import { useToastAction } from "@/components/forms/use-toast-action";
import { ProjectPriorityBadge } from "@/components/projects/project-badges";
import { DateImpactDialog } from "@/components/tasks/date-impact-dialog";
import { useDateDraft, useDateImpact } from "@/components/tasks/date-draft";
import { LabelChips } from "@/components/tasks/label-chip";
import { LabelChoices } from "@/components/tasks/label-picker";
import { useListEditing } from "@/components/tasks/list-editing";
import { PersonAvatar } from "@/components/tasks/person-avatar";
import { StatusBadge } from "@/components/tasks/status-badge";
import { useTaskSaving } from "@/components/tasks/task-saving";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { blockTypeahead } from "@/lib/block-typeahead";
import { formatDateOnly } from "@/lib/dates";
import {
  PROJECT_PRIORITIES,
  PROJECT_PRIORITY_LABELS,
  type ProjectPriority,
} from "@/lib/projects";
import { formatTaskNumber } from "@/lib/tasks";
import {
  assignTaskAction,
  changeTaskDueDateAction,
  changeTaskPriorityAction,
  changeTaskStatusAction,
  setTaskLabelsAction,
} from "@/server/tasks/actions";
import type { TaskRow } from "@/server/tasks/queries";

/**
 * Uma célula que grava sozinha: valor otimista (volta sozinho se o servidor recusar), `version` da linha, aviso
 * do `sonner` e foco de volta quando a linha muda de grupo e a célula é montada de novo.
 */
export function useCellSave({
  row,
  cell,
  name,
  value,
  action,
  failureMessage,
}: {
  row: TaskRow;
  cell: string;
  /** Campo do formulário da action. */
  name: string;
  value: string;
  action: Parameters<typeof useToastAction>[0];
  failureMessage: string;
}) {
  const { focusRef } = useListEditing();
  const key = `${cell}:${row.id}`;
  const [formAction, pending, state] = useToastAction(action, failureMessage);
  const [shown, setShown] = useOptimistic(value);
  const waiting = useTaskSaving(row.id, pending);
  const busy = pending || waiting;
  const ref = useRef<HTMLButtonElement>(null);

  // Só na montagem: é a célula nova de uma linha que mudou de lugar.
  useEffect(() => {
    if (focusRef.current !== key) return;
    focusRef.current = null;
    ref.current?.focus();
  }, [focusRef, key]);

  // A gravação terminou com a célula no mesmo lugar: não há foco para devolver depois.
  const saving = useRef(false);
  useEffect(() => {
    if (saving.current && !pending && focusRef.current === key)
      focusRef.current = null;
    saving.current = pending;
  }, [focusRef, key, pending]);

  function save(next: string, extra: Record<string, string> = {}) {
    if (busy || next === shown) return;
    const data = new FormData();
    data.set("taskId", row.id);
    data.set("version", String(row.version));
    data.set(name, next);
    for (const [field, text] of Object.entries(extra)) data.set(field, text);
    focusRef.current = key;
    startTransition(() => {
      setShown(next);
      formAction(data);
    });
  }

  // `aria-disabled`, e não `disabled`: a célula que espera continua na ordem do Tab.
  const trigger = {
    "aria-busy": pending || undefined,
    "aria-disabled": waiting || undefined,
  };

  return { ref, shown, busy, state, save, trigger };
}

/** Escolha aberta só com a tarefa livre; a que a espera fechou não reabre sozinha. */
export function useCellOpen(busy: boolean) {
  const [open, setOpen] = useState(false);
  if (open && busy) setOpen(false);
  return [open && !busy, (next: boolean) => setOpen(next && !busy)] as const;
}

export const TRIGGER =
  "hover:bg-accent -ms-1.5 max-w-56 px-1.5 font-normal aria-disabled:cursor-wait";

export function StatusCell({ row }: { row: TaskRow }) {
  const { statuses } = useListEditing();
  const { ref, shown, busy, save, trigger } = useCellSave({
    row,
    cell: "status",
    name: "statusId",
    value: row.status.id,
    action: changeTaskStatusAction,
    failureMessage: "Não foi possível mudar o status. Tente de novo.",
  });
  const [open, setOpen] = useCellOpen(busy);
  const status =
    shown === row.status.id
      ? row.status
      : { ...row.status, ...statuses.find((item) => item.id === shown) };
  return (
    <Select
      value={shown}
      onValueChange={save}
      open={open}
      onOpenChange={setOpen}
    >
      <SelectTrigger
        ref={ref}
        size="sm"
        aria-label={`Status de ${formatTaskNumber(row.number)}: ${status.name}`}
        {...trigger}
        onKeyDown={blockTypeahead}
        className={`${TRIGGER} border-transparent dark:bg-transparent [&>svg]:hidden`}
      >
        <SelectValue>
          <StatusBadge name={status.name} color={status.color} />
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {statuses.map((item) => (
          <SelectItem key={item.id} value={item.id}>
            {item.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Nome com iniciais, ou o vazio por extenso; também usado onde não se pode editar. */
export function AssigneeValue({ name }: { name: string | null }) {
  return name ? (
    <span className="inline-flex min-w-0 items-center gap-2">
      <PersonAvatar name={name} />
      <span className="truncate">{name}</span>
    </span>
  ) : (
    <span className="text-muted-foreground">Sem responsável</span>
  );
}

export function AssigneeCell({ row }: { row: TaskRow }) {
  const { members } = useListEditing();
  const { ref, shown, busy, save, trigger } = useCellSave({
    row,
    cell: "responsavel",
    name: "assigneeId",
    value: row.assignee?.id ?? "",
    action: assignTaskAction,
    failureMessage: "Não foi possível trocar o responsável. Tente de novo.",
  });
  const [open, setOpen] = useCellOpen(busy);
  const name =
    shown === (row.assignee?.id ?? "")
      ? (row.assignee?.name ?? null)
      : (members.find((member) => member.id === shown)?.name ?? null);

  // Quem perdeu o acesso continua escolhido na lista, para a marca não cair em "Sem responsável".
  const { assignee } = row;
  const people =
    assignee && !members.some((member) => member.id === assignee.id)
      ? [...members, assignee]
      : members;

  function openWithArrows(event: KeyboardEvent) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    setOpen(true);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          ref={ref}
          type="button"
          variant="ghost"
          size="sm"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`Responsável de ${formatTaskNumber(row.number)}: ${name ?? "Sem responsável"}`}
          {...trigger}
          onKeyDown={openWithArrows}
          className={TRIGGER}
        >
          <AssigneeValue name={name} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0">
        <PersonCommand
          value={shown}
          searchPlaceholder="Buscar por nome"
          options={[
            { value: "", label: "Sem responsável" },
            ...people.map((member) => ({
              value: member.id,
              label: member.name,
            })),
          ]}
          onSelect={(next) => {
            setOpen(false);
            save(next);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function PriorityCell({ row }: { row: TaskRow }) {
  const { ref, shown, busy, save, trigger } = useCellSave({
    row,
    cell: "prioridade",
    name: "priority",
    value: row.priority,
    action: changeTaskPriorityAction,
    failureMessage: "Não foi possível mudar a prioridade. Tente de novo.",
  });
  const [open, setOpen] = useCellOpen(busy);
  const priority = shown as ProjectPriority;
  return (
    <Select
      value={shown}
      onValueChange={save}
      open={open}
      onOpenChange={setOpen}
    >
      <SelectTrigger
        ref={ref}
        size="sm"
        aria-label={`Prioridade de ${formatTaskNumber(row.number)}: ${PROJECT_PRIORITY_LABELS[priority]}`}
        {...trigger}
        onKeyDown={blockTypeahead}
        className={`${TRIGGER} border-transparent dark:bg-transparent [&>svg]:hidden`}
      >
        <SelectValue>
          <ProjectPriorityBadge priority={priority} />
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {PROJECT_PRIORITIES.map((value) => (
          <SelectItem key={value} value={value}>
            {PROJECT_PRIORITY_LABELS[value]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Campo que substitui o botão na célula e grava ao sair ou com Enter (data do vencimento, data e número dos campos). */
export function InlineInput({
  label,
  value,
  onSave,
  onClose,
  type = "date",
  className = "w-36",
}: {
  label: string;
  value: string;
  onSave: (next: string) => void;
  onClose: (refocus: boolean) => void;
  type?: "date" | "text";
  className?: string;
}) {
  const draft = useDateDraft(value, onSave, onClose);
  const { ref } = draft;
  // O botão saiu do lugar: o campo recebe o foco.
  useEffect(() => ref.current?.focus(), [ref]);
  return (
    <Input
      {...draft}
      type={type}
      inputMode={type === "text" ? "decimal" : undefined}
      autoComplete="off"
      aria-label={label}
      className={`-ms-1.5 h-7 px-1.5 ${className}`}
    />
  );
}

/** O botão vira o campo de data na própria célula; passando do início de quem aguarda, confirma (D24). */
export function DueDateCell({ row }: { row: TaskRow }) {
  const { ref, shown, busy, state, save, trigger } = useCellSave({
    row,
    cell: "vencimento",
    name: "dueDate",
    value: row.dueDate ?? "",
    action: changeTaskDueDateAction,
    failureMessage: "Não foi possível mudar o vencimento. Tente de novo.",
  });
  const { impact, pendingDate, close } = useDateImpact(state);
  const [editing, setEditing] = useState(false);
  const refocus = useRef(false);
  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    ref.current?.focus();
  }, [editing, ref]);
  const label = `Vencimento de ${formatTaskNumber(row.number)}`;

  return (
    <>
      {editing ? (
        <InlineInput
          label={label}
          value={shown}
          onSave={save}
          onClose={(back) => {
            refocus.current = back;
            setEditing(false);
          }}
        />
      ) : (
        <Button
          ref={ref}
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`${label}: ${shown ? formatDateOnly(shown) : "Sem vencimento"}`}
          {...trigger}
          onClick={() => setEditing(!busy)}
          className={`${TRIGGER} min-w-16 justify-start tabular-nums`}
        >
          {shown ? (
            formatDateOnly(shown)
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </Button>
      )}
      <DateImpactDialog
        impact={impact}
        onCancel={close}
        onConfirm={() => {
          close();
          if (pendingDate !== undefined)
            save(pendingDate, { confirmImpact: "true" });
        }}
        onClosed={() => ref.current?.focus()}
      />
    </>
  );
}

const idsKey = (ids: string[]) => [...ids].sort().join(",");

/** Etiquetas ao lado do título (L4): clicar nelas, ou no ícone quando não há, abre a escolha. */
export function LabelsCell({ row }: { row: TaskRow }) {
  const { labels: active } = useListEditing();
  const current = idsKey(row.labels.map((label) => label.id));
  const { ref, shown, busy, save, trigger } = useCellSave({
    row,
    cell: "etiquetas",
    name: "labelIds",
    value: current,
    action: setTaskLabelsAction,
    failureMessage: "Não foi possível salvar as etiquetas. Tente de novo.",
  });
  const [open, setOpen] = useCellOpen(busy);

  // Aplicada que não está entre as ativas do projeto é arquivada (D25): pode sair, não volta.
  const options = [
    ...active.map((label) => ({ ...label, archived: false })),
    ...row.labels
      .filter((label) => !active.some((item) => item.id === label.id))
      .map((label) => ({ ...label, archived: true })),
  ];
  if (options.length === 0) return null;
  const chosen =
    shown === current
      ? options.filter((option) =>
          row.labels.some((label) => label.id === option.id),
        )
      : options.filter((option) => shown.split(",").includes(option.id));
  const names = chosen.map((label) => label.name).join(", ");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          ref={ref}
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Etiquetas de ${formatTaskNumber(row.number)}: ${names || "Sem etiquetas"}`}
          {...trigger}
          title={names || "Adicionar etiquetas"}
          className={
            chosen.length > 0
              ? "h-7 max-w-1/3 min-w-0 shrink justify-start overflow-hidden px-0.5 font-normal focus-visible:ring-inset aria-disabled:cursor-wait"
              : "text-muted-foreground size-7 shrink-0 px-0 focus-visible:ring-inset aria-disabled:cursor-wait"
          }
        >
          {chosen.length > 0 ? (
            <LabelChips labels={chosen} inline />
          ) : (
            <Tags className="size-4" aria-hidden />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3">
        <form
          noValidate
          aria-label={`Etiquetas de ${formatTaskNumber(row.number)}`}
          className="grid gap-3"
          // Sem `action`: fechar não pode esperar a gravação.
          onSubmit={(event) => {
            event.preventDefault();
            const ids = String(
              new FormData(event.currentTarget).get("labelIds"),
            );
            setOpen(false);
            save(idsKey(ids ? ids.split(",") : []));
          }}
        >
          <LabelChoices
            taskId={row.id}
            labels={chosen}
            options={options}
            onCancel={() => setOpen(false)}
          />
        </form>
      </PopoverContent>
    </Popover>
  );
}

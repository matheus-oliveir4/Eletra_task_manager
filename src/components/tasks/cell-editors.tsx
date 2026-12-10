"use client";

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
import { useListEditing } from "@/components/tasks/list-editing";
import { PersonAvatar } from "@/components/tasks/person-avatar";
import { StatusBadge } from "@/components/tasks/status-badge";
import { Button } from "@/components/ui/button";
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
import { formatTaskNumber } from "@/lib/tasks";
import {
  assignTaskAction,
  changeTaskStatusAction,
} from "@/server/tasks/actions";
import type { TaskRow } from "@/server/tasks/queries";

/**
 * Uma célula que grava sozinha: valor otimista (volta sozinho se o servidor recusar), `version` da linha, aviso
 * do `sonner` e foco de volta quando a linha muda de grupo e a célula é montada de novo.
 */
function useCellSave({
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
  const [formAction, pending] = useToastAction(action, failureMessage);
  const [shown, setShown] = useOptimistic(value);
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

  function save(next: string) {
    if (pending || next === shown) return;
    const data = new FormData();
    data.set("taskId", row.id);
    data.set("version", String(row.version));
    data.set(name, next);
    focusRef.current = key;
    startTransition(() => {
      setShown(next);
      formAction(data);
    });
  }

  return { ref, shown, pending, save };
}

const TRIGGER = "hover:bg-accent -ms-1.5 max-w-56 px-1.5 font-normal";

export function StatusCell({ row }: { row: TaskRow }) {
  const { statuses } = useListEditing();
  const { ref, shown, pending, save } = useCellSave({
    row,
    cell: "status",
    name: "statusId",
    value: row.status.id,
    action: changeTaskStatusAction,
    failureMessage: "Não foi possível mudar o status. Tente de novo.",
  });
  const [open, setOpen] = useState(false);
  const status =
    shown === row.status.id
      ? row.status
      : { ...row.status, ...statuses.find((item) => item.id === shown) };
  return (
    <Select
      value={shown}
      onValueChange={save}
      open={open}
      onOpenChange={(next) => setOpen(next && !pending)}
    >
      <SelectTrigger
        ref={ref}
        size="sm"
        aria-label={`Status de ${formatTaskNumber(row.number)}: ${status.name}`}
        aria-busy={pending || undefined}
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
  const { ref, shown, pending, save } = useCellSave({
    row,
    cell: "responsavel",
    name: "assigneeId",
    value: row.assignee?.id ?? "",
    action: assignTaskAction,
    failureMessage: "Não foi possível trocar o responsável. Tente de novo.",
  });
  const [open, setOpen] = useState(false);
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
    setOpen(!pending);
  }

  return (
    <Popover open={open} onOpenChange={(next) => setOpen(next && !pending)}>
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
          aria-busy={pending || undefined}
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

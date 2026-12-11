"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  InlineInput,
  TRIGGER,
  useCellOpen,
  useCellSave,
} from "@/components/tasks/cell-editors";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import { blockTypeahead } from "@/lib/block-typeahead";
import {
  MAX_FIELD_TEXT,
  fieldRawValue,
  formatFieldNumber,
  parseFieldValue,
} from "@/lib/custom-fields";
import { formatDateOnly } from "@/lib/dates";
import { formatTaskNumber } from "@/lib/tasks";
import { setTaskFieldValueAction } from "@/server/tasks/actions";
import type { ListColumn } from "@/server/tasks/list-columns";
import type { TaskRow } from "@/server/tasks/queries";

type Option = ListColumn["options"][number];

/** Valor de seleção sem opção: o Select do Radix não aceita `""` como valor de item. */
const NONE = "__sem_valor__";

const missing = <span className="text-muted-foreground">—</span>;

const ids = (raw: string) => (raw ? raw.split(",") : []);

/** Seleção múltipla gravada na ordem das opções, como o servidor faz: a mesma escolha em outra ordem não muda. */
function inOptionOrder(column: ListColumn, raw: string): string {
  const picked = new Set(ids(raw));
  return column.options
    .filter((option) => picked.has(option.id))
    .map((option) => option.id)
    .join(",");
}

/** Opções oferecidas: as ativas e as arquivadas que o valor atual ainda usa (D26). */
function offered(column: ListColumn, raw: string): Option[] {
  const chosen = new Set(ids(raw));
  return column.options.filter(
    (option) => !option.archived || chosen.has(option.id),
  );
}

function numberText(raw: string): string {
  const parsed = parseFieldValue("NUMBER", raw, []);
  return parsed.ok && parsed.value && "numberValue" in parsed.value
    ? formatFieldNumber(parsed.value.numberValue)
    : raw;
}

/** Texto longo (até 1.000 caracteres) numa linha só, curto para caber no nome acessível da célula. */
function shortText(raw: string): string {
  const line = raw.replace(/\s+/g, " ");
  return line.length > 80 ? `${line.slice(0, 80)}…` : line;
}

/** O valor como texto simples: nome acessível das células e soma. */
function valueText(column: ListColumn, raw: string): string {
  switch (column.type) {
    case "CHECKBOX":
      return raw === "true" ? "Sim" : "Não";
    case "NUMBER":
      return raw ? numberText(raw) : "sem valor";
    case "DATE":
      return raw ? formatDateOnly(raw) : "sem valor";
    case "TEXT":
      return raw ? shortText(raw) : "sem valor";
    case "SINGLE_SELECT":
    case "MULTI_SELECT": {
      const labels = column.options
        .filter((option) => ids(raw).includes(option.id))
        .map((option) => option.label);
      return labels.length > 0 ? labels.join(", ") : "sem valor";
    }
  }
}

/** O valor na célula, no formato do protótipo: número à direita, seleção em chips, vazio "—". */
export function FieldValue({
  column,
  raw,
}: {
  column: ListColumn;
  raw: string;
}) {
  if (column.type === "CHECKBOX") return <>{raw === "true" ? "Sim" : "Não"}</>;
  if (!raw) return missing;
  switch (column.type) {
    case "NUMBER":
      return <span className="tabular-nums">{numberText(raw)}</span>;
    case "DATE":
      return <span className="tabular-nums">{formatDateOnly(raw)}</span>;
    case "TEXT":
      return (
        <span className="block max-w-56 truncate" title={raw}>
          {raw}
        </span>
      );
    case "SINGLE_SELECT":
      return <span className="truncate">{valueText(column, raw)}</span>;
    case "MULTI_SELECT":
      return (
        <span className="flex max-w-56 flex-nowrap gap-1 overflow-hidden">
          {column.options
            .filter((option) => ids(raw).includes(option.id))
            .map((option) => (
              <Badge
                key={option.id}
                variant="outline"
                className={option.archived ? "border-dashed" : undefined}
              >
                {option.label}
              </Badge>
            ))}
        </span>
      );
  }
}

/** Grava um campo da tarefa: a mesma célula que status e prioridade, com a action de campos. */
function useFieldSave(row: TaskRow, column: ListColumn) {
  const raw = fieldRawValue(column.type, row.values[column.id] ?? null);
  const current =
    column.type === "MULTI_SELECT" ? inOptionOrder(column, raw) : raw;
  const cell = useCellSave({
    row,
    cell: `campo-${column.id}`,
    name: "value",
    value: current,
    action: setTaskFieldValueAction,
    failureMessage: "Não foi possível salvar o campo. Tente de novo.",
  });
  const label = `${column.name} de ${formatTaskNumber(row.number)}`;
  return {
    ...cell,
    label,
    named: `${label}: ${valueText(column, cell.shown)}`,
    save: (next: string) => cell.save(next, { fieldId: column.id }),
  };
}

type CellProps = { row: TaskRow; column: ListColumn };

/** Número e data: o botão vira o campo na própria célula; Enter ou sair gravam, Esc volta. */
function InlineFieldCell({ row, column }: CellProps) {
  const { ref, shown, busy, label, named, save, trigger } = useFieldSave(
    row,
    column,
  );
  const [editing, setEditing] = useState(false);
  const refocus = useRef(false);
  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    ref.current?.focus();
  }, [editing, ref]);
  const number = column.type === "NUMBER";
  return editing ? (
    <InlineInput
      label={label}
      value={shown}
      type={number ? "text" : "date"}
      className={number ? "w-28 text-right" : "w-36"}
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
      aria-label={named}
      {...trigger}
      onClick={() => setEditing(!busy)}
      className={`${TRIGGER} min-w-16 ${number ? "ms-auto justify-end" : "justify-start"}`}
    >
      <FieldValue column={column} raw={shown} />
    </Button>
  );
}

/** Texto: abre num popover com várias linhas; Enter grava, Shift+Enter quebra a linha, Esc cancela. */
function TextFieldCell({ row, column }: CellProps) {
  const { ref, shown, busy, label, named, save, trigger } = useFieldSave(
    row,
    column,
  );
  const [open, setOpen] = useCellOpen(busy);
  const area = useRef<HTMLTextAreaElement>(null);
  const cancelled = useRef(false);

  function commit() {
    const next = area.current?.value.trim() ?? shown;
    if (next !== shown) save(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return;
    event.preventDefault();
    commit();
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) cancelled.current = false;
        // Sair do campo (clique fora) grava o rascunho; Esc e fechar sem escrever não.
        else if (!cancelled.current) commit();
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          ref={ref}
          type="button"
          variant="ghost"
          size="sm"
          aria-label={named}
          {...trigger}
          className={`${TRIGGER} justify-start`}
        >
          <FieldValue column={column} raw={shown} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="grid w-80 gap-1.5 p-3"
        onEscapeKeyDown={() => {
          cancelled.current = true;
        }}
      >
        <Textarea
          ref={area}
          aria-label={label}
          aria-describedby={`${row.id}-${column.id}-dica`}
          rows={4}
          maxLength={MAX_FIELD_TEXT}
          defaultValue={shown}
          onKeyDown={onKeyDown}
        />
        <p
          id={`${row.id}-${column.id}-dica`}
          className="text-muted-foreground text-xs"
        >
          Enter grava; Shift+Enter quebra a linha; Esc cancela.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/** Seleção única: escolher grava; "Sem valor" apaga. */
function SelectFieldCell({ row, column }: CellProps) {
  const { ref, shown, busy, named, save, trigger } = useFieldSave(row, column);
  const [open, setOpen] = useCellOpen(busy);
  return (
    <Select
      value={shown || NONE}
      onValueChange={(next) => save(next === NONE ? "" : next)}
      open={open}
      onOpenChange={setOpen}
    >
      <SelectTrigger
        ref={ref}
        size="sm"
        aria-label={named}
        {...trigger}
        onKeyDown={blockTypeahead}
        className={`${TRIGGER} border-transparent dark:bg-transparent [&>svg]:hidden`}
      >
        <SelectValue>
          <FieldValue column={column} raw={shown} />
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Sem valor</SelectItem>
        {offered(column, shown).map((option) => (
          <SelectItem key={option.id} value={option.id}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function MultiChoices({
  column,
  initial,
  label,
  onApply,
  onCancel,
}: {
  column: ListColumn;
  initial: string;
  label: string;
  onApply: (next: string) => void;
  onCancel: () => void;
}) {
  const [picked, setPicked] = useState(() => new Set(ids(initial)));
  return (
    <form
      noValidate
      aria-label={label}
      className="grid gap-3"
      // Sem `action`: fechar não pode esperar a gravação.
      onSubmit={(event) => {
        event.preventDefault();
        onApply(inOptionOrder(column, [...picked].join(",")));
      }}
    >
      <ul className="grid max-h-56 gap-0.5 overflow-y-auto">
        {offered(column, initial).map((option) => {
          const id = `${label}-${option.id}`;
          return (
            <li key={option.id}>
              <label
                htmlFor={id}
                className="hover:bg-muted/70 flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm"
              >
                <Checkbox
                  id={id}
                  checked={picked.has(option.id)}
                  onCheckedChange={(next) =>
                    setPicked((current) => {
                      const copy = new Set(current);
                      if (next === true) copy.add(option.id);
                      else copy.delete(option.id);
                      return copy;
                    })
                  }
                />
                {option.label}
                {option.archived ? " (arquivada)" : ""}
              </label>
            </li>
          );
        })}
      </ul>
      <span className="flex gap-2">
        <Button type="submit" size="sm">
          Aplicar
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </span>
    </form>
  );
}

/** Seleção múltipla: caixas de seleção num popover e "Aplicar", como as etiquetas. */
function MultiFieldCell({ row, column }: CellProps) {
  const { ref, shown, busy, label, named, save, trigger } = useFieldSave(
    row,
    column,
  );
  const [open, setOpen] = useCellOpen(busy);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          ref={ref}
          type="button"
          variant="ghost"
          size="sm"
          aria-label={named}
          {...trigger}
          className={`${TRIGGER} justify-start`}
        >
          <FieldValue column={column} raw={shown} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-3">
        <MultiChoices
          column={column}
          initial={shown}
          label={label}
          onCancel={() => setOpen(false)}
          onApply={(next) => {
            setOpen(false);
            save(next);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Caixa de seleção: marca e desmarca direto na célula. */
function CheckboxFieldCell({ row, column }: CellProps) {
  const { shown, named, save, trigger } = useFieldSave(row, column);
  return (
    <Checkbox
      checked={shown === "true"}
      onCheckedChange={(next) => save(next === true ? "true" : "false")}
      aria-label={named}
      {...trigger}
      className="aria-disabled:cursor-wait"
    />
  );
}

/**
 * Célula de um campo personalizado na lista (R1, R3): o controle do tipo para quem grava campos
 * (`can.fields`) e o valor puro para os demais.
 */
export function FieldCell({ row, column }: CellProps) {
  if (!row.can.fields)
    return (
      <FieldValue
        column={column}
        raw={fieldRawValue(column.type, row.values[column.id] ?? null)}
      />
    );
  switch (column.type) {
    case "NUMBER":
    case "DATE":
      return <InlineFieldCell row={row} column={column} />;
    case "TEXT":
      return <TextFieldCell row={row} column={column} />;
    case "SINGLE_SELECT":
      return <SelectFieldCell row={row} column={column} />;
    case "MULTI_SELECT":
      return <MultiFieldCell row={row} column={column} />;
    case "CHECKBOX":
      return <CheckboxFieldCell row={row} column={column} />;
  }
}

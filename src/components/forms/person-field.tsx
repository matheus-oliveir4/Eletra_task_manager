"use client";

import { useId, useState } from "react";
import { cn } from "cn";
import { ChevronsUpDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { describedBy, FieldFrame } from "./field-frame";
import { matchesSearch, toRadix } from "./field-value";
import type { SelectFieldProps } from "./select-field";
import { useFieldValue } from "./use-field-value";

type PersonFieldProps = SelectFieldProps & {
  searchPlaceholder?: string;
  emptyText?: string;
};

/** A lista com busca, sem o campo em volta: a célula da tabela usa a mesma. */
export function PersonCommand({
  options,
  value,
  searchPlaceholder = "Buscar por nome ou matrícula",
  emptyText = "Nenhuma pessoa encontrada.",
  onSelect,
}: {
  options: SelectFieldProps["options"];
  value: string;
  searchPlaceholder?: string;
  emptyText?: string;
  onSelect: (value: string) => void;
}) {
  return (
    <Command
      defaultValue={toRadix(value)}
      filter={(_value, search, keywords) =>
        matchesSearch(keywords?.join(" ") ?? "", search) ? 1 : 0
      }
    >
      <CommandInput
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
      />
      <CommandList>
        <CommandEmpty>{emptyText}</CommandEmpty>
        <CommandGroup>
          {options.map((option) => (
            <CommandItem
              key={option.value}
              value={toRadix(option.value)}
              keywords={[option.label]}
              disabled={option.disabled}
              data-checked={option.value === value}
              onSelect={() => onSelect(option.value)}
            >
              {option.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

/**
 * Seletor com busca, para listas que crescem (pessoas e equipes). Mesma API do SelectField; a busca
 * ignora acento e maiúsculas e procura em todo o rótulo (nome e, quando aparece, matrícula).
 */
export function PersonField({
  label,
  name,
  options,
  errors,
  hint,
  id,
  value,
  defaultValue,
  onChange,
  disabled,
  required,
  "aria-describedby": describedByProp,
  className,
  labelClassName,
  searchPlaceholder = "Buscar por nome ou matrícula",
  emptyText = "Nenhuma pessoa encontrada.",
}: PersonFieldProps) {
  const autoId = useId();
  const fieldId = id ?? (name ? `campo-${name}` : autoId);
  const [open, setOpen] = useState(false);
  const { current, setCurrent, inputRef, resetDefault } = useFieldValue({
    value,
    defaultValue,
    options,
    onChange,
  });
  const selected = options.find((option) => option.value === current);
  return (
    <FieldFrame
      id={fieldId}
      label={label}
      labelClassName={labelClassName}
      hint={hint}
      errors={errors}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={open}
            id={fieldId}
            disabled={disabled}
            aria-invalid={errors?.length ? true : undefined}
            aria-describedby={describedBy(
              fieldId,
              hint,
              errors,
              describedByProp,
            )}
            aria-required={required || undefined}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                setOpen(true);
              }
            }}
            className={cn(
              "dark:bg-input/30 w-full min-w-0 justify-between font-normal",
              !selected && "text-muted-foreground",
              className,
            )}
          >
            <span className="truncate">{selected?.label ?? "Selecione"}</span>
            <ChevronsUpDownIcon
              className="text-muted-foreground size-4 shrink-0"
              aria-hidden
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) min-w-60 p-0"
        >
          <PersonCommand
            options={options}
            value={current}
            searchPlaceholder={searchPlaceholder}
            emptyText={emptyText}
            onSelect={(next) => {
              setCurrent(next);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      <input
        ref={inputRef}
        type="hidden"
        name={name}
        value={current}
        data-default={resetDefault}
        disabled={disabled}
      />
    </FieldFrame>
  );
}

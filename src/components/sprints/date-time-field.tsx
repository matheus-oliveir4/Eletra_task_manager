"use client";

import { useId, useState } from "react";
import { FieldsetError } from "@/components/forms/fieldset-error";
import { Input } from "@/components/ui/input";

/**
 * Data e hora em dois campos nativos, montados em `AAAA-MM-DDTHH:mm` num campo oculto (o formato do schema do
 * servidor, no fuso da organização). Só monta o valor quando os dois estão preenchidos: nunca um instante pela metade.
 * O erro do servidor é anunciado no grupo e marca os dois campos como inválidos.
 */
export function DateTimeField({
  label,
  name,
  defaultValue = "",
  errors,
  hint,
}: {
  /** "Início": vira "Data de início" e "Hora de início" nos campos. */
  label: string;
  name: string;
  /** `AAAA-MM-DDTHH:mm`, como o servidor devolve. */
  defaultValue?: string;
  errors?: string[];
  hint?: string;
}) {
  const id = useId();
  const [initialDate = "", initialTime = ""] = defaultValue.split("T");
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime);
  const lower = label.toLowerCase();
  const errorId = `${id}-erro`;
  const hintId = `${id}-dica`;
  const invalid = errors?.length ? true : undefined;
  const describedBy =
    [hint ? hintId : null, errors?.length ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <fieldset className="grid min-w-0 gap-1.5">
      <legend className="mb-1.5 text-sm leading-none font-medium">
        {label}
      </legend>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,8rem)] gap-2">
        <Input
          type="date"
          aria-label={`Data de ${lower}`}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        />
        <Input
          type="time"
          aria-label={`Hora de ${lower}`}
          value={time}
          onChange={(event) => setTime(event.target.value)}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        />
      </div>
      <input
        type="hidden"
        name={name}
        value={date && time ? `${date}T${time}` : ""}
      />
      {hint ? (
        <p id={hintId} className="text-muted-foreground text-sm">
          {hint}
        </p>
      ) : null}
      {errors?.length ? (
        <FieldsetError id={errorId} message={errors.join(" ")} />
      ) : null}
    </fieldset>
  );
}

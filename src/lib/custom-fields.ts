/** Os mesmos valores do enum `CustomFieldType` do schema (D26). */
export const CUSTOM_FIELD_TYPES = [
  "TEXT",
  "NUMBER",
  "DATE",
  "SINGLE_SELECT",
  "MULTI_SELECT",
  "CHECKBOX",
] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

export const CUSTOM_FIELD_TYPE_LABELS: Record<CustomFieldType, string> = {
  TEXT: "Texto",
  NUMBER: "Número",
  DATE: "Data",
  SINGLE_SELECT: "Seleção única",
  MULTI_SELECT: "Seleção múltipla",
  CHECKBOX: "Caixa de seleção",
};

/** Tipos com opções (D26). */
export function isSelectType(type: CustomFieldType): boolean {
  return type === "SINGLE_SELECT" || type === "MULTI_SELECT";
}

export const MAX_FIELD_TEXT = 1000;
export const MAX_MULTI_SELECT_OPTIONS = 20;

/** Exatamente uma coluna preenchida (D27; o CHECK `task_field_value_one` confere no banco). */
export type FieldValueData =
  | { textValue: string }
  | { numberValue: string }
  | { dateValue: string }
  | { booleanValue: true }
  | { optionIds: string[] };

/** `value: null` = sem valor (a linha é apagada). */
export type ParsedFieldValue =
  { ok: true; value: FieldValueData | null } | { ok: false; error: string };

const NUMBER_PATTERN = /^(-?)(\d{1,14})(?:[.,](\d{1,4}))?$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const valid = (value: FieldValueData | null): ParsedFieldValue => ({
  ok: true,
  value,
});
const invalid = (error: string): ParsedFieldValue => ({ ok: false, error });

function parseNumber(raw: string): ParsedFieldValue {
  const match = NUMBER_PATTERN.exec(raw);
  if (!match)
    return invalid(
      "Informe um número com até 14 dígitos inteiros e 4 decimais, como 1250,75.",
    );
  const [, sign, digits, decimals] = match;
  // Mesma forma do Decimal lido do banco ("007,10" → "7.1"), para comparar com o valor gravado.
  const integer = digits.replace(/^0+(?=\d)/, "");
  const fraction = (decimals ?? "").replace(/0+$/, "");
  const isZero = integer === "0" && !fraction;
  const number = `${isZero ? "" : sign}${integer}${fraction ? `.${fraction}` : ""}`;
  return valid({ numberValue: number });
}

function parseDate(raw: string): ParsedFieldValue {
  const match = DATE_PATTERN.exec(raw);
  if (match) {
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    )
      return valid({ dateValue: raw });
  }
  return invalid("Informe uma data válida.");
}

function parseOptions(
  type: "SINGLE_SELECT" | "MULTI_SELECT",
  raw: string,
  activeOptionIds: readonly string[],
): ParsedFieldValue {
  const ids = raw
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (ids.length === 0) return valid(null);
  if (type === "SINGLE_SELECT" && ids.length > 1)
    return invalid("Escolha uma opção.");
  if (ids.length > MAX_MULTI_SELECT_OPTIONS)
    return invalid(`Escolha no máximo ${MAX_MULTI_SELECT_OPTIONS} opções.`);
  if (new Set(ids).size !== ids.length)
    return invalid("Há uma opção repetida.");
  const allowed = new Set(activeOptionIds);
  if (!ids.every((id) => allowed.has(id)))
    return invalid("Escolha uma opção da lista.");
  return valid({ optionIds: ids });
}

/**
 * Valor enviado pelo formulário → coluna do tipo (D27). `activeOptionIds` são as opções não arquivadas
 * do campo; o serviço decide se mantém uma opção arquivada já gravada.
 */
export function parseFieldValue(
  type: CustomFieldType,
  raw: string,
  activeOptionIds: readonly string[],
): ParsedFieldValue {
  const value = raw.trim();
  switch (type) {
    case "TEXT":
      if (!value) return valid(null);
      if (value.length > MAX_FIELD_TEXT)
        return invalid("O texto deve ter no máximo 1.000 caracteres.");
      return valid({ textValue: value });
    case "NUMBER":
      return value ? parseNumber(value) : valid(null);
    case "DATE":
      return value ? parseDate(value) : valid(null);
    case "CHECKBOX":
      if (value === "true") return valid({ booleanValue: true });
      if (value === "false" || !value) return valid(null);
      return invalid("Valor inválido.");
    case "SINGLE_SELECT":
    case "MULTI_SELECT":
      return parseOptions(type, value, activeOptionIds);
  }
}

/**
 * Número gravado ("1250.75", a forma do Decimal) no formato brasileiro ("1.250,75"), por texto: o
 * Decimal(18,4) tem mais dígitos do que o `number` do JavaScript guarda sem arredondar.
 */
export function formatFieldNumber(value: string): string {
  const [integer, fraction] = fieldNumberInput(value).split(",");
  const sign = integer.startsWith("-") ? "-" : "";
  const digits = integer
    .slice(sign.length)
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}${digits}${fraction ? `,${fraction}` : ""}`;
}

/** Número gravado no campo de edição: vírgula decimal, sem separador de milhar (aceito por `parseFieldValue`). */
export function fieldNumberInput(value: string): string {
  return value.replace(".", ",");
}

/** O valor gravado como o formulário o envia (D27): o que o campo de edição começa mostrando. */
export function fieldRawValue(
  type: CustomFieldType,
  value: FieldValueData | null,
): string {
  if (!value) return type === "CHECKBOX" ? "false" : "";
  if ("textValue" in value) return value.textValue;
  if ("numberValue" in value) return fieldNumberInput(value.numberValue);
  if ("dateValue" in value) return value.dateValue;
  if ("booleanValue" in value) return "true";
  return value.optionIds.join(",");
}

export const MAX_FIELD_NAME = 60;

/**
 * D29: nome livre no projeto de destino. Repetido (sem diferenciar maiúsculas) recebe " (2)", " (3)"…,
 * cortando o nome para caber em 60 caracteres. `takenKeys` usa a mesma chave de `keyOf`.
 */
export function uniqueCopyName(
  name: string,
  takenKeys: ReadonlySet<string>,
  keyOf: (name: string) => string,
): string {
  if (!takenKeys.has(keyOf(name))) return name;
  for (let n = 2; ; n += 1) {
    const suffix = ` (${n})`;
    const candidate = `${name.slice(0, MAX_FIELD_NAME - suffix.length).trimEnd()}${suffix}`;
    if (!takenKeys.has(keyOf(candidate))) return candidate;
  }
}

export type FieldOption = { value: string; label: string; disabled?: boolean };

/** O Radix e o cmdk não aceitam item com valor vazio; o vazio vira esta sentinela só dentro deles. */
export const EMPTY_VALUE = "__vazio__";

export const toRadix = (value: string) => (value === "" ? EMPTY_VALUE : value);

export const fromRadix = (value: string) =>
  value === EMPTY_VALUE ? "" : value;

/** Igual ao `<select>` nativo: sem valor inicial, vale a primeira opção habilitada. */
export function initialValue(
  defaultValue: string | undefined,
  options: FieldOption[],
): string {
  if (defaultValue !== undefined) return defaultValue;
  return options.find((option) => !option.disabled)?.value ?? "";
}

/** Igual ao nativo: se o valor não está entre as opções, vale a primeira opção habilitada. */
export function resolveValue(value: string, options: FieldOption[]): string {
  if (options.length === 0 || options.some((option) => option.value === value))
    return value;
  return initialValue(undefined, options);
}

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Busca da lista de pessoas: sem acento nem maiúsculas, em qualquer parte do rótulo. */
export function matchesSearch(label: string, search: string): boolean {
  const term = normalize(search);
  return term === "" || normalize(label).includes(term);
}

import { screen } from "@testing-library/react";

/** O que as helpers usam do user-event (serve para `userEvent` e para `userEvent.setup()`). */
type Clicker = { click: (element: Element) => Promise<unknown> };
type Typist = Clicker & { keyboard: (text: string) => Promise<unknown> };

/**
 * Abre o campo de seleção (SelectField ou PersonField), pelo rótulo ou pelo elemento, e escolhe a opção
 * pelo nome. Substitui o `selectOptions` do `<select>` nativo.
 */
export async function chooseOption(
  user: Clicker,
  field: string | RegExp | HTMLElement,
  option: string | RegExp,
) {
  await user.click(
    field instanceof HTMLElement ? field : screen.getByLabelText(field),
  );
  await user.click(await screen.findByRole("option", { name: option }));
}

/** Nomes das opções de um campo de seleção: abre, lê e fecha com Esc. */
export async function optionNames(user: Typist, trigger: HTMLElement) {
  await user.click(trigger);
  const names = (await screen.findAllByRole("option")).map(
    (option) => option.textContent,
  );
  await user.keyboard("{Escape}");
  return names;
}

/**
 * Valor que o campo de seleção enviaria (o campo oculto ao lado do gatilho). Substitui o `toHaveValue`
 * do `<select>` nativo.
 */
export function fieldValue(trigger: HTMLElement) {
  const input = trigger.parentElement?.querySelector<HTMLInputElement>(
    ':scope > input[type="hidden"]',
  );
  if (!input) throw new Error("Campo de seleção sem valor oculto.");
  return input.value;
}

/** Valor que o formulário enviaria para `name` (null se o campo não for enviado). */
export function submittedValue(form: HTMLFormElement, name: string) {
  return new FormData(form).get(name);
}

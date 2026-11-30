import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/** Abre o campo de seleção (SelectField ou PersonField) pelo rótulo e escolhe a opção pelo nome. */
export async function chooseOption(
  user: UserEvent,
  label: string | RegExp,
  option: string | RegExp,
) {
  await user.click(screen.getByLabelText(label));
  await user.click(await screen.findByRole("option", { name: option }));
}

/** Valor que o formulário enviaria para `name` (null se o campo não for enviado). */
export function submittedValue(form: HTMLFormElement, name: string) {
  return new FormData(form).get(name);
}

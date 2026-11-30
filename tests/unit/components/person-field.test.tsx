import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { PersonField } from "@/components/forms/person-field";
import { chooseOption, submittedValue } from "../../support/choose";

const people = [
  { value: "", label: "Sem responsável" },
  { value: "u1", label: "João Câmara · E2E0007" },
  { value: "u2", label: "Maria Souza · E2E0008" },
];

function renderInForm(ui: ReactElement) {
  const result = render(<form aria-label="teste">{ui}</form>);
  const form = screen.getByRole("form", { name: "teste" }) as HTMLFormElement;
  return { ...result, form };
}

describe("PersonField", () => {
  it("mostra a pessoa atual e envia o id escolhido, fechando a lista com o foco no campo", async () => {
    const user = userEvent.setup();
    const { form } = renderInForm(
      <PersonField
        label="Responsável"
        name="assigneeId"
        defaultValue=""
        options={people}
      />,
    );
    const trigger = screen.getByRole("combobox", { name: "Responsável" });
    expect(trigger).toHaveTextContent("Sem responsável");
    expect(submittedValue(form, "assigneeId")).toBe("");

    await chooseOption(user, "Responsável", /Maria Souza/);

    expect(trigger).toHaveTextContent("Maria Souza · E2E0008");
    expect(submittedValue(form, "assigneeId")).toBe("u2");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("busca por nome sem acento e por matrícula", async () => {
    const user = userEvent.setup();
    renderInForm(
      <PersonField label="Responsável" name="assigneeId" options={people} />,
    );
    await user.click(screen.getByLabelText("Responsável"));
    const search = await screen.findByPlaceholderText(
      "Buscar por nome ou matrícula",
    );

    await user.type(search, "joao");
    expect(screen.getByRole("option", { name: /João Câmara/ })).toBeVisible();
    expect(screen.queryByRole("option", { name: /Maria/ })).toBeNull();

    await user.clear(search);
    await user.type(search, "e2e0008");
    expect(screen.getByRole("option", { name: /Maria Souza/ })).toBeVisible();
    expect(screen.queryByRole("option", { name: /João/ })).toBeNull();
  });

  it("sem resultado, avisa que ninguém foi encontrado", async () => {
    const user = userEvent.setup();
    renderInForm(
      <PersonField label="Responsável" name="assigneeId" options={people} />,
    );
    await user.click(screen.getByLabelText("Responsável"));
    await user.type(
      await screen.findByPlaceholderText("Buscar por nome ou matrícula"),
      "zzz",
    );
    expect(await screen.findByText("Nenhuma pessoa encontrada.")).toBeVisible();
  });

  it("aceita textos próprios para equipes", async () => {
    const user = userEvent.setup();
    renderInForm(
      <PersonField
        label="Equipe"
        name="targetId"
        options={[{ value: "t1", label: "Obras · 2 integrantes" }]}
        searchPlaceholder="Buscar equipe"
        emptyText="Nenhuma equipe encontrada."
      />,
    );
    await user.click(screen.getByLabelText("Equipe"));
    await user.type(await screen.findByPlaceholderText("Buscar equipe"), "x");
    expect(await screen.findByText("Nenhuma equipe encontrada.")).toBeVisible();
  });

  it("volta à opção vazia e envia vazio", async () => {
    const user = userEvent.setup();
    const { form } = renderInForm(
      <PersonField
        label="Responsável"
        name="assigneeId"
        defaultValue="u1"
        options={people}
      />,
    );
    await chooseOption(user, "Responsável", "Sem responsável");
    expect(submittedValue(form, "assigneeId")).toBe("");
  });

  it("volta ao valor inicial quando o formulário é limpo e liga o erro ao campo", async () => {
    const user = userEvent.setup();
    const { form } = renderInForm(
      <PersonField
        label="Responsável"
        name="assigneeId"
        defaultValue="u1"
        options={people}
        errors={["Escolha alguém com acesso."]}
      />,
    );
    const trigger = screen.getByRole("combobox", { name: "Responsável" });
    expect(trigger).toHaveAttribute("aria-invalid", "true");
    expect(trigger).toHaveAccessibleDescription("Escolha alguém com acesso.");
    await chooseOption(user, "Responsável", /Maria/);
    form.reset();
    expect(
      await screen.findByRole("combobox", { name: "Responsável" }),
    ).toHaveTextContent("João Câmara");
    expect(submittedValue(form, "assigneeId")).toBe("u1");
  });
});

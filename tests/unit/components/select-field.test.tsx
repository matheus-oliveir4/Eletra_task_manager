import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactElement, useActionState } from "react";
import { describe, expect, it, vi } from "vitest";
import { SelectField } from "@/components/forms/select-field";
import { chooseOption, submittedValue } from "../../support/choose";

const priorities = [
  { value: "LOW", label: "Baixa" },
  { value: "MEDIUM", label: "Média" },
  { value: "HIGH", label: "Alta" },
];

function renderInForm(ui: ReactElement) {
  const result = render(<form aria-label="teste">{ui}</form>);
  const form = screen.getByRole("form", { name: "teste" }) as HTMLFormElement;
  return { ...result, form };
}

const options = [{ value: "a", label: "Opção A" }];

/** Formulário com action do React 19: a action devolve o valor enviado, como os `values` de uma falha. */
function ActionForm({ onChange }: { onChange: (event: unknown) => void }) {
  const [sent, action] = useActionState(
    async (_previous: string, data: FormData) => String(data.get("priority")),
    "LOW",
  );
  return (
    <form aria-label="teste" action={action}>
      <SelectField
        label="Prioridade"
        name="priority"
        defaultValue={sent}
        options={priorities}
        onChange={onChange}
      />
      <p>Enviado: {sent}</p>
      <button type="submit">Enviar</button>
    </form>
  );
}

describe("SelectField", () => {
  it("liga dica, erro e aria-describedby externo", () => {
    render(
      <SelectField
        label="Papel"
        name="papel"
        options={options}
        hint="Dica"
        errors={["Erro"]}
        aria-describedby="externo"
      />,
    );
    const select = screen.getByLabelText("Papel");
    expect(select).toHaveAttribute("aria-invalid", "true");
    const ids = select.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(ids).toEqual(["externo", "campo-papel-dica", "campo-papel-erro"]);
  });

  it("sem erro nem dica não há aria-invalid nem aria-describedby", () => {
    render(<SelectField label="Papel" name="papel" options={options} />);
    const select = screen.getByLabelText("Papel");
    expect(select).not.toHaveAttribute("aria-invalid");
    expect(select).not.toHaveAttribute("aria-describedby");
  });

  it("liga o rótulo ao campo, mostra a escolha e envia o valor", async () => {
    const user = userEvent.setup();
    const { form } = renderInForm(
      <SelectField
        label="Prioridade"
        name="priority"
        defaultValue="MEDIUM"
        options={priorities}
      />,
    );
    const trigger = screen.getByRole("combobox", { name: "Prioridade" });
    expect(trigger).toHaveTextContent("Média");
    expect(submittedValue(form, "priority")).toBe("MEDIUM");

    await chooseOption(user, "Prioridade", "Alta");

    expect(trigger).toHaveTextContent("Alta");
    expect(submittedValue(form, "priority")).toBe("HIGH");
  });

  it("aceita opção de valor vazio e envia vazio", async () => {
    const user = userEvent.setup();
    const { form } = renderInForm(
      <SelectField
        label="Lista"
        name="lista"
        defaultValue="l1"
        options={[
          { value: "", label: "Todas" },
          { value: "l1", label: "Geral" },
        ]}
      />,
    );
    await chooseOption(user, "Lista", "Todas");
    expect(screen.getByRole("combobox", { name: "Lista" })).toHaveTextContent(
      "Todas",
    );
    expect(submittedValue(form, "lista")).toBe("");
  });

  it("sem valor inicial usa a primeira opção habilitada e não deixa escolher a desabilitada", async () => {
    const user = userEvent.setup();
    const { form } = renderInForm(
      <SelectField
        label="Nível"
        name="level"
        options={[
          { value: "ADMIN", label: "Administrar", disabled: true },
          { value: "VIEW", label: "Ver" },
          { value: "COMMENT", label: "Comentar" },
        ]}
      />,
    );
    expect(submittedValue(form, "level")).toBe("VIEW");
    await user.click(screen.getByLabelText("Nível"));
    expect(
      await screen.findByRole("option", { name: "Administrar" }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("avisa a mudança no formato do evento nativo", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderInForm(
      <SelectField
        label="Prioridade"
        name="priority"
        defaultValue="LOW"
        options={priorities}
        onChange={onChange}
      />,
    );
    await chooseOption(user, "Prioridade", "Alta");
    expect(onChange).toHaveBeenCalledWith({ target: { value: "HIGH" } });
  });

  it("volta ao valor inicial quando o formulário é limpo", async () => {
    const user = userEvent.setup();
    const { form } = renderInForm(
      <SelectField
        label="Prioridade"
        name="priority"
        defaultValue="LOW"
        options={priorities}
      />,
    );
    await chooseOption(user, "Prioridade", "Alta");
    form.reset();
    expect(
      await screen.findByRole("combobox", { name: "Prioridade" }),
    ).toHaveTextContent("Baixa");
    expect(submittedValue(form, "priority")).toBe("LOW");
  });

  it("acompanha um valor inicial novo (valores devolvidos pelo servidor)", () => {
    const { rerender, form } = renderInForm(
      <SelectField
        label="Prioridade"
        name="priority"
        defaultValue="LOW"
        options={priorities}
      />,
    );
    rerender(
      <form aria-label="teste">
        <SelectField
          label="Prioridade"
          name="priority"
          defaultValue="HIGH"
          options={priorities}
        />
      </form>,
    );
    expect(
      screen.getByRole("combobox", { name: "Prioridade" }),
    ).toHaveTextContent("Alta");
    expect(submittedValue(form, "priority")).toBe("HIGH");
  });

  it("quando a opção escolhida sai da lista, volta à primeira, como o nativo", async () => {
    const user = userEvent.setup();
    const folders = [
      { value: "", label: "Sem pasta" },
      { value: "f1", label: "Fase 1" },
    ];
    const { rerender, form } = renderInForm(
      <SelectField label="Pasta" name="folderId" options={folders} />,
    );
    await chooseOption(user, "Pasta", "Fase 1");
    expect(submittedValue(form, "folderId")).toBe("f1");
    rerender(
      <form aria-label="teste">
        <SelectField label="Pasta" name="folderId" options={[folders[0]]} />
      </form>,
    );
    expect(screen.getByRole("combobox", { name: "Pasta" })).toHaveTextContent(
      "Sem pasta",
    );
    expect(submittedValue(form, "folderId")).toBe("");
  });

  it("depois de uma action mantém o valor devolvido, sem key, e a limpeza não avisa mudança", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ActionForm onChange={onChange} />);
    await chooseOption(user, "Prioridade", "Alta");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText("Enviado: HIGH");

    const form = screen.getByRole("form", { name: "teste" }) as HTMLFormElement;
    expect(
      screen.getByRole("combobox", { name: "Prioridade" }),
    ).toHaveTextContent("Alta");
    expect(submittedValue(form, "priority")).toBe("HIGH");
    expect(onChange.mock.calls).toEqual([[{ target: { value: "HIGH" } }]]);
  });

  it("controlado: mostra o value recebido e só avisa a mudança", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { form } = renderInForm(
      <SelectField
        label="Prioridade"
        name="priority"
        value="LOW"
        onChange={onChange}
        options={priorities}
      />,
    );
    await chooseOption(user, "Prioridade", "Alta");
    expect(onChange).toHaveBeenCalledWith({ target: { value: "HIGH" } });
    expect(
      screen.getByRole("combobox", { name: "Prioridade" }),
    ).toHaveTextContent("Baixa");
    expect(submittedValue(form, "priority")).toBe("LOW");
  });

  it("liga dica e erro ao campo e marca como inválido e obrigatório", () => {
    renderInForm(
      <SelectField
        label="Espaço"
        name="spaceId"
        required
        options={[{ value: "s1", label: "Obras" }]}
        hint="Onde o projeto fica."
        errors={["Escolha um espaço."]}
      />,
    );
    const trigger = screen.getByRole("combobox", { name: "Espaço" });
    expect(trigger).toHaveAttribute("aria-invalid", "true");
    expect(trigger).toHaveAttribute("aria-required", "true");
    expect(trigger).toHaveAccessibleDescription(
      "Onde o projeto fica. Escolha um espaço.",
    );
  });

  it("desabilitado: não abre e não envia o valor", () => {
    const { form } = renderInForm(
      <SelectField
        label="Prioridade"
        name="priority"
        defaultValue="LOW"
        disabled
        options={priorities}
      />,
    );
    expect(screen.getByRole("combobox", { name: "Prioridade" })).toBeDisabled();
    expect(submittedValue(form, "priority")).toBeNull();
  });

  it("abre e escolhe pelo teclado", async () => {
    const user = userEvent.setup();
    const { form } = renderInForm(
      <SelectField
        label="Prioridade"
        name="priority"
        defaultValue="LOW"
        options={priorities}
      />,
    );
    screen.getByRole("combobox", { name: "Prioridade" }).focus();
    await user.keyboard("{ArrowDown}");
    await screen.findByRole("listbox");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(submittedValue(form, "priority")).toBe("MEDIUM");
  });
});

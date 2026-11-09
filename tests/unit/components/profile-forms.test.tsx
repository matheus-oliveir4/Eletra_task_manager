import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordForm } from "@/components/profile/change-password-form";
import { ProfileForm } from "@/components/profile/profile-form";
import type { FormState } from "@/lib/form-state";
import {
  changeOwnPasswordSchema,
  updateProfileSchema,
} from "@/lib/validation/users";

type ActionFn = (prev: FormState, formData: FormData) => Promise<FormState>;
const updateProfileAction = vi.fn<ActionFn>();
const changeOwnPasswordAction = vi.fn<ActionFn>();
vi.mock("@/server/auth/actions", () => ({
  updateProfileAction: (prev: FormState, fd: FormData) =>
    updateProfileAction(prev, fd),
  changeOwnPasswordAction: (prev: FormState, fd: FormData) =>
    changeOwnPasswordAction(prev, fd),
}));

beforeEach(() => {
  updateProfileAction.mockReset();
  changeOwnPasswordAction.mockReset();
});

const nameError: ActionFn = async (_prev, fd) => ({
  status: "error",
  message: "Revise os campos destacados.",
  fieldErrors: { name: ["Informe o nome."] },
  values: { name: String(fd.get("name")), version: "3" },
});

describe("ProfileForm", () => {
  it("contrato: envia version e name aceitos por updateProfileSchema", async () => {
    updateProfileAction.mockResolvedValue({ status: "idle" });
    render(<ProfileForm name="Maria Souza" version={3} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar perfil" }),
    );
    expect(updateProfileAction).toHaveBeenCalledTimes(1);
    const formData = updateProfileAction.mock.calls[0][1];
    expect([...formData.keys()].sort()).toEqual(["name", "version"]);
    const parsed = updateProfileSchema.safeParse(Object.fromEntries(formData));
    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({ version: 3, name: "Maria Souza" });
  });

  it("erro por campo: aria-invalid, foco e valor digitado preservado", async () => {
    updateProfileAction.mockImplementation(nameError);
    render(<ProfileForm name="Maria Souza" version={3} />);
    await userEvent.clear(screen.getByLabelText("Nome"));
    await userEvent.type(screen.getByLabelText("Nome"), "X");
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar perfil" }),
    );
    expect(await screen.findByText("Informe o nome.")).toBeInTheDocument();
    const after = screen.getByLabelText("Nome");
    expect(after).toHaveAttribute("aria-invalid", "true");
    expect(after).toHaveValue("X");
    await vi.waitFor(() => expect(after).toHaveFocus());
  });

  it("segundo erro com outro valor mantém o novo valor digitado", async () => {
    updateProfileAction.mockImplementation(nameError);
    render(<ProfileForm name="Maria Souza" version={3} />);
    const submit = screen.getByRole("button", { name: "Salvar perfil" });
    await userEvent.clear(screen.getByLabelText("Nome"));
    await userEvent.type(screen.getByLabelText("Nome"), "A");
    await userEvent.click(submit);
    await screen.findByText("Informe o nome.");
    await userEvent.clear(screen.getByLabelText("Nome"));
    await userEvent.type(screen.getByLabelText("Nome"), "AB");
    await userEvent.click(submit);
    // "AB" já está no campo antes da resposta: espera a segunda chamada e o foco (só ocorre
    // após o novo estado de erro) para então conferir que o valor sobreviveu ao reset do form.
    await vi.waitFor(() => {
      expect(updateProfileAction).toHaveBeenCalledTimes(2);
      expect(screen.getByLabelText("Nome")).toHaveFocus();
    });
    expect(screen.getByLabelText("Nome")).toHaveValue("AB");
  });

  it("mostra a mensagem de sucesso", async () => {
    updateProfileAction.mockResolvedValue({
      status: "success",
      message: "Perfil atualizado.",
    });
    render(<ProfileForm name="Maria Souza" version={3} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar perfil" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Perfil atualizado.",
    );
  });
});

describe("ChangePasswordForm", () => {
  async function fill() {
    await userEvent.type(
      screen.getByLabelText("Senha atual"),
      "senha-antiga-1",
    );
    await userEvent.type(screen.getByLabelText("Nova senha"), "senha-nova-123");
    await userEvent.type(
      screen.getByLabelText("Confirme a nova senha"),
      "senha-nova-123",
    );
  }

  it("contrato: envia campos aceitos por changeOwnPasswordSchema", async () => {
    changeOwnPasswordAction.mockResolvedValue({ status: "idle" });
    render(<ChangePasswordForm />);
    await fill();
    await userEvent.click(
      screen.getByRole("button", { name: "Alterar senha" }),
    );
    expect(changeOwnPasswordAction).toHaveBeenCalledTimes(1);
    const formData = changeOwnPasswordAction.mock.calls[0][1];
    expect([...formData.keys()].sort()).toEqual([
      "confirmPassword",
      "currentPassword",
      "password",
    ]);
    expect(
      changeOwnPasswordSchema.safeParse(Object.fromEntries(formData)).success,
    ).toBe(true);
  });

  it("erro por campo marca aria-invalid e foca o campo", async () => {
    changeOwnPasswordAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { currentPassword: ["Senha atual incorreta."] },
    });
    render(<ChangePasswordForm />);
    await fill();
    await userEvent.click(
      screen.getByRole("button", { name: "Alterar senha" }),
    );
    expect(
      await screen.findByText("Senha atual incorreta."),
    ).toBeInTheDocument();
    const field = screen.getByLabelText("Senha atual");
    expect(field).toHaveAttribute("aria-invalid", "true");
    await vi.waitFor(() => expect(field).toHaveFocus());
  });

  it("os campos de senha ficam vazios depois do erro", async () => {
    changeOwnPasswordAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { currentPassword: ["Senha atual incorreta."] },
    });
    render(<ChangePasswordForm />);
    await fill();
    await userEvent.click(
      screen.getByRole("button", { name: "Alterar senha" }),
    );
    await screen.findByText("Senha atual incorreta.");
    for (const label of ["Senha atual", "Nova senha", "Confirme a nova senha"])
      expect(screen.getByLabelText(label)).toHaveValue("");
  });

  it("os campos de senha ficam vazios depois do sucesso", async () => {
    changeOwnPasswordAction.mockResolvedValue({
      status: "success",
      message: "Senha alterada. Suas outras sessões foram encerradas.",
    });
    render(<ChangePasswordForm />);
    await fill();
    await userEvent.click(
      screen.getByRole("button", { name: "Alterar senha" }),
    );
    await screen.findByRole("status");
    for (const label of ["Senha atual", "Nova senha", "Confirme a nova senha"])
      expect(screen.getByLabelText(label)).toHaveValue("");
  });

  it("inclui o campo de usuário oculto para gerenciadores de senha, sem enviá-lo à action", async () => {
    changeOwnPasswordAction.mockResolvedValue({ status: "idle" });
    const { container } = render(<ChangePasswordForm username="EL001" />);
    const username = container.querySelector<HTMLInputElement>(
      'input[autocomplete="username"]',
    );
    expect(username).toHaveValue("EL001");
    expect(username).toHaveAttribute("readonly");
    expect(username).toHaveAttribute("aria-hidden", "true");
    await fill();
    await userEvent.click(
      screen.getByRole("button", { name: "Alterar senha" }),
    );
    const keys = [...changeOwnPasswordAction.mock.calls[0][1].keys()];
    expect(keys).not.toContain("username");
  });

  it("sem matrícula não renderiza o campo de usuário", () => {
    const { container } = render(<ChangePasswordForm username={null} />);
    expect(
      container.querySelector('input[autocomplete="username"]'),
    ).toBeNull();
  });

  it("erro geral foca a mensagem", async () => {
    changeOwnPasswordAction.mockResolvedValue({
      status: "error",
      message: "Muitas tentativas. Aguarde.",
    });
    render(<ChangePasswordForm />);
    await userEvent.click(
      screen.getByRole("button", { name: "Alterar senha" }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Muitas tentativas. Aguarde.");
    await vi.waitFor(() => expect(alert).toHaveFocus());
  });

  it("sucesso mostra a mensagem", async () => {
    changeOwnPasswordAction.mockResolvedValue({
      status: "success",
      message: "Senha alterada. Suas outras sessões foram encerradas.",
    });
    render(<ChangePasswordForm />);
    await userEvent.click(
      screen.getByRole("button", { name: "Alterar senha" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Senha alterada.",
    );
  });
});

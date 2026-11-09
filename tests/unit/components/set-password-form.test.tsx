import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SetPasswordForm } from "@/components/auth/set-password-form";
import type { FormState } from "@/lib/form-state";
import { setPasswordSchema } from "@/lib/validation/users";

describe("SetPasswordForm", () => {
  it("mostra erro por campo, marca aria-invalid e foca o primeiro erro", async () => {
    const action = vi.fn(async (): Promise<FormState> => ({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { confirmPassword: ["As senhas não conferem."] },
    }));
    render(<SetPasswordForm action={action} submitLabel="Definir senha" />);
    await userEvent.type(screen.getByLabelText("Nova senha"), "senha-valida-1");
    await userEvent.type(
      screen.getByLabelText("Confirme a senha"),
      "outra-coisa-1",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Definir senha" }),
    );

    expect(
      await screen.findByText("As senhas não conferem."),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Revise os campos destacados.",
    );
    const confirm = screen.getByLabelText("Confirme a senha");
    expect(confirm).toHaveAttribute("aria-invalid", "true");
    expect(confirm).toHaveFocus();
  });

  it("contrato: envia password e confirmPassword aceitos por setPasswordSchema", async () => {
    const action = vi.fn<
      (prev: FormState, formData: FormData) => Promise<FormState>
    >(async () => ({ status: "idle" }));
    render(<SetPasswordForm action={action} submitLabel="Definir senha" />);
    await userEvent.type(screen.getByLabelText("Nova senha"), "senha-valida-1");
    await userEvent.type(
      screen.getByLabelText("Confirme a senha"),
      "senha-valida-1",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Definir senha" }),
    );

    expect(action).toHaveBeenCalledTimes(1);
    const formData = action.mock.calls[0][1];
    expect([...formData.keys()].sort()).toEqual([
      "confirmPassword",
      "password",
    ]);
    const parsed = setPasswordSchema.safeParse(Object.fromEntries(formData));
    expect(parsed.success).toBe(true);
  });

  it("erro só com mensagem geral move o foco para a mensagem", async () => {
    const action = async (): Promise<FormState> => ({
      status: "error",
      message: "Link expirado.",
    });
    render(<SetPasswordForm action={action} submitLabel="Definir senha" />);
    await userEvent.click(
      screen.getByRole("button", { name: "Definir senha" }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Link expirado.");
    await vi.waitFor(() => expect(alert).toHaveFocus());
  });

  it("falha repetida foca a mensagem de novo", async () => {
    const action = async (): Promise<FormState> => ({
      status: "error",
      message: "Link expirado.",
    });
    render(<SetPasswordForm action={action} submitLabel="Definir senha" />);
    const submit = screen.getByRole("button", { name: "Definir senha" });
    await userEvent.click(submit);
    const alert = await screen.findByRole("alert");
    await vi.waitFor(() => expect(alert).toHaveFocus());

    alert.blur();
    expect(alert).not.toHaveFocus();
    await userEvent.click(submit);
    await vi.waitFor(() => expect(screen.getByRole("alert")).toHaveFocus());
  });
});

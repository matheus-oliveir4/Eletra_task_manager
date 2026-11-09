import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/app/(auth)/login/login-form";

const replace = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh }),
}));
const signIn = vi.fn();
vi.mock("@/lib/auth-client", () => ({
  authClient: { signIn: { username: (...args: unknown[]) => signIn(...args) } },
}));

beforeEach(() => {
  replace.mockClear();
  refresh.mockClear();
  signIn.mockReset();
});

async function fill(matricula: string, password: string) {
  if (matricula)
    await userEvent.type(screen.getByLabelText("Matrícula"), matricula);
  if (password) await userEvent.type(screen.getByLabelText("Senha"), password);
  await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
}

describe("LoginForm", () => {
  it("campos vazios mostram erros por campo, focam o primeiro e não chamam o authClient", async () => {
    render(<LoginForm passwordJustSet={false} />);
    await fill("", "");
    expect(await screen.findByText("Informe a matrícula.")).toBeInTheDocument();
    expect(screen.getByText("Informe a senha.")).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(screen.getByLabelText("Matrícula")).toHaveFocus(),
    );
    expect(signIn).not.toHaveBeenCalled();
  });

  it("401 move o foco para a mensagem de erro", async () => {
    signIn.mockResolvedValue({ error: { status: 401 } });
    render(<LoginForm passwordJustSet={false} />);
    await fill("EL001", "senha-errada");
    const alert = await screen.findByRole("alert");
    await vi.waitFor(() => expect(alert).toHaveFocus());
  });

  it("outro 4xx (conta bloqueada) mostra a mesma mensagem do 401", async () => {
    signIn.mockResolvedValue({ error: { status: 403 } });
    render(<LoginForm passwordJustSet={false} />);
    await fill("EL001", "qualquer");
    expect(
      await screen.findByText("Matrícula ou senha inválidas."),
    ).toBeInTheDocument();
  });

  it("exceção de rede mostra mensagem genérica e reabilita o botão", async () => {
    signIn.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<LoginForm passwordJustSet={false} />);
    await fill("EL001", "qualquer");
    expect(
      await screen.findByText(
        "Não foi possível entrar agora. Tente novamente.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
  });

  it("erro 5xx mostra mensagem genérica e reabilita o botão", async () => {
    signIn.mockResolvedValue({ error: { status: 500 } });
    render(<LoginForm passwordJustSet={false} />);
    await fill("EL001", "qualquer");
    expect(
      await screen.findByText(
        "Não foi possível entrar agora. Tente novamente.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
  });

  it("401 mostra matrícula ou senha inválidas", async () => {
    signIn.mockResolvedValue({ error: { status: 401 } });
    render(<LoginForm passwordJustSet={false} />);
    await fill("EL001", "senha-errada");
    expect(
      await screen.findByText("Matrícula ou senha inválidas."),
    ).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("429 mostra a mensagem de muitas tentativas", async () => {
    signIn.mockResolvedValue({ error: { status: 429 } });
    render(<LoginForm passwordJustSet={false} />);
    await fill("EL001", "qualquer");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Muitas tentativas. Aguarde um minuto e tente novamente.",
    );
  });

  it("sucesso redireciona para /inicio", async () => {
    signIn.mockResolvedValue({ error: null });
    render(<LoginForm passwordJustSet={false} />);
    await fill("EL001", "senha-correta");
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/inicio"));
    expect(signIn).toHaveBeenCalledWith({
      username: "EL001",
      password: "senha-correta",
    });
  });

  it("mostra a mensagem de senha definida com passwordJustSet", () => {
    render(<LoginForm passwordJustSet />);
    expect(
      screen.getByText(
        "Senha definida. Entre com sua matrícula e a nova senha.",
      ),
    ).toBeInTheDocument();
  });
});

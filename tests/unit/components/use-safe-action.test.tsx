import { act, render, screen } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useSafeAction } from "@/components/forms/use-safe-action";
import type { FormState } from "@/lib/form-state";

class Boundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? (
      <p>Capturado: {this.state.error.message}</p>
    ) : (
      this.props.children
    );
  }
}

function Harness({
  action,
}: {
  action: (state: FormState, data: FormData) => Promise<FormState>;
}) {
  const [state, formAction] = useSafeAction(action);
  return (
    <form action={formAction}>
      <p>{state.status === "error" ? state.message : "ocioso"}</p>
      <button type="submit">Enviar</button>
    </form>
  );
}

describe("useSafeAction", () => {
  it("falha de rede ou de servidor vira mensagem, sem travar", async () => {
    render(
      <Harness
        action={async () => {
          throw new Error("fetch failed");
        }}
      />,
    );
    await act(async () => screen.getByRole("button").click());
    expect(
      await screen.findByText("Não foi possível salvar. Tente novamente."),
    ).toBeInTheDocument();
  });

  it("redirect do Next (ex.: sessão expirada) segue adiante, sem virar mensagem de erro", async () => {
    const { redirect } = await import("next/navigation");
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Boundary>
        <Harness
          action={async () => {
            redirect("/login");
          }}
        />
      </Boundary>,
    );
    await act(async () => screen.getByRole("button").click());
    expect(
      await screen.findByText(/Capturado: NEXT_REDIRECT/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Não foi possível salvar. Tente novamente."),
    ).toBeNull();
  });
});

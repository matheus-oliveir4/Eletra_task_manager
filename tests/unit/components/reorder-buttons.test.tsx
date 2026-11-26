import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReorderButtons } from "@/components/tasks/reorder-buttons";
import type { FormState } from "@/lib/form-state";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const action =
  vi.fn<(state: FormState, data: FormData) => Promise<FormState>>();
const names: Record<string, string> = { a: "Alfa", b: "Beta", c: "Gama" };

function Items({ order }: { order: string[] }) {
  return (
    <ul>
      {order.map((id, index) => (
        <li key={id}>
          {names[id]}
          <ReorderButtons
            action={action}
            scope={{ name: "projectId", id: "p1" }}
            ids={order}
            index={index}
            name={names[id]}
          />
        </li>
      ))}
    </ul>
  );
}

beforeEach(() => {
  action.mockReset();
  toast.success.mockReset();
  action.mockResolvedValue({ status: "success", message: "Ordem salva." });
});

describe("ReorderButtons (D10, teclado)", () => {
  it("depois de descer, o foco continua no mesmo botão do item movido e a posição é anunciada", async () => {
    const { rerender } = render(<Items order={["a", "b", "c"]} />);
    screen.getByRole("button", { name: "Descer Alfa" }).focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    rerender(<Items order={["b", "a", "c"]} />);
    await vi.waitFor(() =>
      expect(screen.getByRole("button", { name: "Descer Alfa" })).toHaveFocus(),
    );
    expect(toast.success).toHaveBeenCalledWith(
      "Alfa movido para a posição 2 de 3.",
    );
  });

  it("ao chegar à ponta, o foco vai para o botão oposto", async () => {
    const { rerender } = render(<Items order={["a", "b", "c"]} />);
    screen.getByRole("button", { name: "Descer Beta" }).focus();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    rerender(<Items order={["a", "c", "b"]} />);
    await vi.waitFor(() =>
      expect(screen.getByRole("button", { name: "Subir Beta" })).toHaveFocus(),
    );
    expect(screen.getByRole("button", { name: "Descer Beta" })).toBeDisabled();
  });

  it("durante o envio, o botão não perde o foco e um segundo clique não envia de novo", async () => {
    action.mockReturnValue(new Promise(() => {}));
    render(<Items order={["a", "b", "c"]} />);
    const down = screen.getByRole("button", { name: "Descer Alfa" });
    await userEvent.click(down);
    await vi.waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    await userEvent.click(down);
    expect(action).toHaveBeenCalledTimes(1);
    expect(down).toHaveFocus();
    expect(down).toHaveAttribute("aria-disabled", "true");
    // O Button só estiliza disabled:; aria-disabled precisa do próprio sinal visual.
    expect(down).toHaveClass("aria-disabled:opacity-50");
  });
});

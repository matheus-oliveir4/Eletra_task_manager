import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConflictAlert } from "@/components/forms/conflict-alert";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const timeZone = "America/Sao_Paulo";

describe("ConflictAlert", () => {
  it.each([
    ["Esta tarefa foi alterada", "Esta tarefa foi alterada por Gina"],
    ["Esta lista foi alterada", "Esta lista foi alterada por Gina"],
    ["Este status foi alterado", "Este status foi alterado por Gina"],
  ])("concorda o gênero: %s", (subject, expected) => {
    render(
      <ConflictAlert
        conflict={{ by: "Gina", at: null }}
        subject={subject}
        timeZone={timeZone}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      `${expected}. O que você digitou foi mantido.`,
    );
  });

  it("mostra o horário no fuso da organização e recarrega a versão atual", async () => {
    render(
      <ConflictAlert
        conflict={{ by: null, at: "2026-11-24T15:00:00.000Z" }}
        subject="Esta tarefa foi alterada"
        timeZone={timeZone}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Esta tarefa foi alterada por outra pessoa em 24\/11\/2026.*12:00/,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Carregar a versão atual" }),
    );
    expect(refresh).toHaveBeenCalled();
  });
});

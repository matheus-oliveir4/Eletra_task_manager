import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EntityForm } from "@/components/org/entity-form";
import type { OrgKind } from "@/components/org/org-kinds";
import type { FormState } from "@/lib/form-state";
import { createSpaceSchema, updateSpaceSchema } from "@/lib/validation/spaces";
import { createTeamSchema, updateTeamSchema } from "@/lib/validation/teams";

type ActionFn = (prev: FormState, data: FormData) => Promise<FormState>;
const action = vi.fn<ActionFn>();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const timeZone = "America/Sao_Paulo";
const initial = {
  id: "x1",
  version: 3,
  name: "Engenharia",
  description: "Projetos elétricos",
};

beforeEach(() => {
  action.mockReset();
  refresh.mockReset();
});

const schemas = {
  team: { create: createTeamSchema, edit: updateTeamSchema },
  space: { create: createSpaceSchema, edit: updateSpaceSchema },
} as const;

describe.each(["team", "space"] as const)(
  "EntityForm (%s)",
  (kind: OrgKind) => {
    it("contrato: criação envia os campos do schema real", async () => {
      action.mockResolvedValue({ status: "idle" });
      render(
        <EntityForm
          kind={kind}
          mode="create"
          action={action}
          timeZone={timeZone}
        />,
      );
      await userEvent.type(screen.getByLabelText("Nome"), "Obras civis");
      await userEvent.type(
        screen.getByLabelText("Descrição (opcional)"),
        "Campo",
      );
      await userEvent.click(screen.getByRole("button", { name: /^Criar/ }));
      const data = action.mock.calls[0][1];
      expect([...data.keys()].sort()).toEqual(
        Object.keys(schemas[kind].create.shape).sort(),
      );
      expect(
        schemas[kind].create.safeParse(Object.fromEntries(data)).success,
      ).toBe(true);
    });

    it("contrato: edição envia id e versão aceitos pelo schema real", async () => {
      action.mockResolvedValue({ status: "idle" });
      render(
        <EntityForm
          kind={kind}
          mode="edit"
          action={action}
          timeZone={timeZone}
          initial={initial}
        />,
      );
      expect(screen.getByLabelText("Nome")).toHaveValue("Engenharia");
      await userEvent.click(
        screen.getByRole("button", { name: "Salvar alterações" }),
      );
      const data = action.mock.calls[0][1];
      expect([...data.keys()].sort()).toEqual(
        Object.keys(schemas[kind].edit.shape).sort(),
      );
      const parsed = schemas[kind].edit.safeParse(Object.fromEntries(data));
      expect(parsed.success).toBe(true);
      expect(parsed.data).toMatchObject({ version: 3, name: "Engenharia" });
    });

    it("mostra erros por campo, mantém o digitado e foca o campo inválido", async () => {
      action.mockResolvedValue({
        status: "error",
        message: "Revise os campos destacados.",
        fieldErrors: { name: ["Já existe com este nome."] },
        values: { name: "Dup", description: "d" },
      });
      render(
        <EntityForm
          kind={kind}
          mode="create"
          action={action}
          timeZone={timeZone}
        />,
      );
      await userEvent.type(screen.getByLabelText("Nome"), "Dup");
      await userEvent.click(screen.getByRole("button", { name: /^Criar/ }));
      await vi.waitFor(() =>
        expect(screen.getByLabelText("Nome")).toHaveAttribute(
          "aria-invalid",
          "true",
        ),
      );
      const name = screen.getByLabelText("Nome");
      expect(name).toHaveValue("Dup");
      expect(screen.getByText("Já existe com este nome.")).toBeInTheDocument();
      // O foco vem num efeito, depois da renderização com o erro.
      await vi.waitFor(() => expect(name).toHaveFocus());
    });

    it("conflito mostra quem alterou e recarrega a versão atual", async () => {
      action.mockResolvedValue({
        status: "error",
        message:
          "Este registro foi alterado por outra pessoa enquanto você editava.",
        conflict: { by: "Ada Adm", at: "2026-11-20T15:00:00.000Z" },
        values: { name: "Meu nome" },
      });
      render(
        <EntityForm
          kind={kind}
          mode="edit"
          action={action}
          timeZone={timeZone}
          initial={initial}
        />,
      );
      await userEvent.click(
        screen.getByRole("button", { name: "Salvar alterações" }),
      );
      expect(await screen.findByRole("alert")).toHaveTextContent(
        /alterad[oa] por Ada Adm em 20\/11\/2026/,
      );
      expect(screen.getByLabelText("Nome")).toHaveValue("Meu nome");
      await userEvent.click(
        screen.getByRole("button", { name: "Carregar a versão atual" }),
      );
      expect(refresh).toHaveBeenCalled();
    });
  },
);

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ProfileLoading from "@/app/(app)/perfil/loading";
import SettingsLoading from "@/app/(app)/projetos/[id]/configuracoes/loading";
import NewTaskLoading from "@/app/(app)/projetos/[id]/tarefas/nova/loading";
import NewProjectLoading from "@/app/(app)/projetos/novo/loading";

describe("esqueletos das telas de leitura", () => {
  it.each([
    ["perfil", ProfileLoading, "Carregando perfil…"],
    [
      "projetos/novo",
      NewProjectLoading,
      "Carregando formulário de novo projeto…",
    ],
    ["configuracoes", SettingsLoading, "Carregando configurações do projeto…"],
    ["tarefas/nova", NewTaskLoading, "Carregando formulário de nova tarefa…"],
  ])(
    "%s é anunciado como status e usa a largura de leitura",
    (_, Loading, text) => {
      render(<Loading />);
      const status = screen.getByRole("status");
      expect(status).toHaveTextContent(text);
      expect(status.closest(".max-w-6xl")).not.toBeNull();
    },
  );
});

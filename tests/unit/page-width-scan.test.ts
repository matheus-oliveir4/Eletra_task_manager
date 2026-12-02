import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/** AGENTS.md, L1: telas de trabalho usam a largura total; leitura e formulário, `max-w-6xl` centralizado. */
const EXPECTED: Record<string, "trabalho" | "leitura"> = {
  "inicio/page.tsx": "trabalho",
  "projetos/page.tsx": "trabalho",
  "projetos/[id]/page.tsx": "trabalho",
  "projetos/[id]/tarefas/page.tsx": "trabalho",
  "projetos/[id]/tarefas/[numero]/page.tsx": "trabalho",
  "perfil/page.tsx": "leitura",
  "admin/usuarios/page.tsx": "leitura",
  "admin/equipes/page.tsx": "leitura",
  "admin/equipes/[id]/page.tsx": "leitura",
  "admin/espacos/page.tsx": "leitura",
  "admin/espacos/[id]/page.tsx": "leitura",
  "projetos/novo/page.tsx": "leitura",
  "projetos/[id]/configuracoes/page.tsx": "leitura",
  "projetos/[id]/tarefas/nova/page.tsx": "leitura",
};

/** Esqueletos de carregamento das telas de leitura com a mesma largura da página que substituem. */
const LOADINGS: Record<string, "leitura"> = {
  "admin/usuarios/loading.tsx": "leitura",
  "admin/equipes/loading.tsx": "leitura",
  "admin/espacos/loading.tsx": "leitura",
};

const ROOT = join("src", "app", "(app)");

const pages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? pages(join(dir, entry.name))
      : entry.name === "page.tsx"
        ? [relative(ROOT, join(dir, entry.name)).split(sep).join("/")]
        : [],
  );

describe("largura das páginas de (app)", () => {
  it("toda página tem a largura definida nesta lista", () => {
    expect(pages(ROOT).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each([...Object.entries(EXPECTED), ...Object.entries(LOADINGS)])(
    "%s usa PageContainer %s",
    (page, variant) => {
      const source = readFileSync(join(ROOT, page), "utf8");
      const variants = [
        ...source.matchAll(/<PageContainer[^>]*variant="(\w+)"/g),
      ].map((match) => match[1]);
      expect(variants).toContain(variant);
      expect(new Set(variants)).toEqual(new Set([variant]));
    },
  );
});
